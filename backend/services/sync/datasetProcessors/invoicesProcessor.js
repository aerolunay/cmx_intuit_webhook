const { generateHash } = require("../../../utils/hash");

const {
  ensureTable,
  getTableRowsNormalized,
  addRows,
  updateRowByIndex
} = require("../../excel/graphService");

const {
  queryQuickBooks,
  createEntity,
  updateEntity
} = require("../../qbo/qboApiService");

const TABLE = "Invoices";

const COLUMNS = [
  "InvoiceNo",
  "ID",
  "Customer",
  "Item",
  "Qty",
  "UnitPrice",
  "Amount",
  "Hash",
  "qb_modified_at"
];

/*
========================================
UTILS
========================================
*/
function toMillis(val) {
  if (!val) return null;
  const ms = new Date(val).getTime();
  return Number.isNaN(ms) ? null : ms;
}

function buildSignature(rows) {
  return generateHash(
    rows.map(r => [r.Item, r.Qty, r.UnitPrice])
  );
}

/*
========================================
ROW BUILDER
========================================
*/
function toRow(obj) {
  const row = [
    obj.InvoiceNo || "",
    String(obj.ID || ""),
    obj.Customer || "",
    obj.Item || "",
    obj.Qty || "",
    obj.UnitPrice || "",
    obj.Amount || "",
    generateHash([
      obj.InvoiceNo,
      obj.Customer,
      obj.Item,
      obj.Qty,
      obj.UnitPrice
    ]),
    obj.QbModifiedAt || obj.qb_modified_at || ""
  ];

  while (row.length < COLUMNS.length) row.push("");
  return row.slice(0, COLUMNS.length);
}

/*
========================================
MAP EXCEL
========================================
*/
function mapExcel(row) {
  const v = row.values || [];

  return {
    rowIndex: row.index,
    InvoiceNo: v[0] || "",
    ID: String(v[1] || ""),
    Customer: v[2] || "",
    Item: v[3] || "",
    Qty: Number(v[4] || 1),
    UnitPrice: Number(v[5] || 0),
    Amount: Number(v[6] || 0),
    Hash: v[7] || "",
    qb_modified_at: v[8] || ""
  };
}

/*
========================================
MAP QBO
========================================
*/
function mapQboInvoiceToRows(inv) {
  const invoiceNo = inv.DocNumber || "";
  const invoiceId = String(inv.Id || "");
  const customer = inv.CustomerRef?.name || "";
  const qbModifiedAt = inv.MetaData?.LastUpdatedTime || "";

  const lines = (inv.Line || []).filter(
    l => l.DetailType === "SalesItemLineDetail"
  );

  return lines.map(line => ({
    InvoiceNo: invoiceNo,
    ID: invoiceId,
    Customer: customer,
    Item: line.SalesItemLineDetail?.ItemRef?.name || "",
    Qty: Number(line.SalesItemLineDetail?.Qty || 1),
    UnitPrice: Number(line.SalesItemLineDetail?.UnitPrice || 0),
    Amount: Number(line.Amount || 0),
    QbModifiedAt: qbModifiedAt
  }));
}

/*
========================================
GROUP
========================================
*/
function groupInvoices(rows) {
  const map = {};
  for (const r of rows) {
    if (!r.InvoiceNo) continue;
    if (!map[r.InvoiceNo]) map[r.InvoiceNo] = [];
    map[r.InvoiceNo].push(r);
  }
  return map;
}

/*
========================================
LOOKUPS
========================================
*/
async function getCustomerMap(realmId) {
  const res = await queryQuickBooks(
    realmId,
    "SELECT * FROM Customer MAXRESULTS 1000"
  );

  const map = {};
  (res.Customer || []).forEach(c => {
    map[c.DisplayName] = c.Id;
  });

  return map;
}

async function getItemMap(realmId) {
  const res = await queryQuickBooks(
    realmId,
    "SELECT * FROM Item MAXRESULTS 1000"
  );

  const map = {};
  (res.Item || []).forEach(i => {
    map[i.Name] = i.Id;
  });

  return map;
}

/*
========================================
VALIDATION
========================================
*/
function validate(rows) {
  if (!rows[0].Customer) return "Missing Customer";

  for (const r of rows) {
    if (!r.Item) return "Missing Item";
    if (!r.Qty || r.Qty <= 0) return "Invalid Qty";
  }

  return null;
}

/*
========================================
BUILD CREATE
========================================
*/
async function buildCreatePayload(rows, customerMap, itemMap) {
  const customerId = customerMap[rows[0].Customer];
  if (!customerId) throw new Error("Customer not found");

  const lines = rows.map(r => {
    const itemId = itemMap[r.Item];
    if (!itemId) throw new Error(`Item not found: ${r.Item}`);

    return {
      Amount: r.Amount,
      DetailType: "SalesItemLineDetail",
      SalesItemLineDetail: {
        ItemRef: { value: itemId },
        Qty: r.Qty,
        UnitPrice: r.UnitPrice
      }
    };
  });

  return {
    DocNumber: rows[0].InvoiceNo,
    CustomerRef: { value: customerId },
    Line: lines
  };
}

/*
========================================
BUILD UPDATE
========================================
*/
async function buildUpdatePayload(rows, qboInv, customerMap, itemMap) {
  const base = await buildCreatePayload(rows, customerMap, itemMap);

  return {
    Id: qboInv.Id,
    SyncToken: qboInv.SyncToken,
    sparse: false,
    ...base
  };
}

/*
========================================
SYNC INVOICES
========================================
*/
async function syncInvoices({ realmId }) {
  console.log("🧾 Syncing Invoices...");

  await ensureTable(realmId, TABLE, COLUMNS);

  const customerMap = await getCustomerMap(realmId);
  const itemMap = await getItemMap(realmId);

  /*
  ========================================
  LOAD DATA
  ========================================
  */
  const qboRes = await queryQuickBooks(
    realmId,
    "SELECT * FROM Invoice MAXRESULTS 1000"
  );

  const qboInvoices = qboRes.Invoice || [];
  const qboRows = qboInvoices.flatMap(mapQboInvoiceToRows);

  const excelRows = await getTableRowsNormalized(realmId, TABLE);
  const excel = excelRows.map(mapExcel);

  const excelMap = new Map(excel.filter(x => x.ID).map(x => [x.ID, x]));

  /*
  ========================================
  INSERT QBO → EXCEL
  ========================================
  */
  const toInsert = [];

  for (const q of qboRows) {
    if (!excelMap.has(q.ID)) {
      toInsert.push(toRow(q));
    }
  }

  if (toInsert.length) {
    await addRows(realmId, TABLE, toInsert);
    console.log(`➕ Added ${toInsert.length} invoice rows`);
  }

  /*
  ========================================
  REFRESH + GROUP
  ========================================
  */
  const latest = (await getTableRowsNormalized(realmId, TABLE)).map(mapExcel);
  const grouped = groupInvoices(latest);

  const qboMap = new Map(qboInvoices.map(i => [String(i.Id), i]));

  /*
  ========================================
  RESOLVE
  ========================================
  */
  for (const [invoiceNo, rows] of Object.entries(grouped)) {

    const error = validate(rows);
    if (error) {
      console.warn(`⚠️ Skip ${invoiceNo}: ${error}`);
      continue;
    }

    const existing = rows.find(r => r.ID);

    /*
    ========================================
    CREATE
    ========================================
    */
    if (!existing) {
      const payload = await buildCreatePayload(rows, customerMap, itemMap);
      const created = await createEntity(realmId, "Invoice", payload);

      for (const r of rows) {
        await updateRowByIndex(
          realmId,
          TABLE,
          r.rowIndex,
          toRow({
            ...r,
            ID: created.Id,
            QbModifiedAt: created.MetaData?.LastUpdatedTime
          })
        );
      }

      console.log("🆕 Created Invoice:", created.Id);
      continue;
    }

    const qboInv = qboMap.get(existing.ID);
    if (!qboInv) continue;

    const qboRowsLatest = mapQboInvoiceToRows(qboInv);

    const excelSig = buildSignature(rows);
    const qboSig = buildSignature(qboRowsLatest);

    if (excelSig === qboSig) continue;

    const qTime = toMillis(qboInv.MetaData?.LastUpdatedTime);
    const eTime = toMillis(existing.qb_modified_at);

    /*
    ========================================
    QB WINS
    ========================================
    */
    if (qTime && eTime && qTime > eTime) {
      console.log("⬇️ QB won:", existing.ID);

      for (let i = 0; i < rows.length; i++) {
        const q = qboRowsLatest[i] || qboRowsLatest[0];

        await updateRowByIndex(
          realmId,
          TABLE,
          rows[i].rowIndex,
          toRow(q)
        );
      }

      continue;
    }

    /*
    ========================================
    EXCEL WINS
    ========================================
    */
    const diff = Math.abs((qTime || 0) - (eTime || 0));

    if (diff < 1000 && excelSig !== qboSig) {
      console.log("⬆️ Excel won:", existing.ID);

      const payload = await buildUpdatePayload(
        rows,
        qboInv,
        customerMap,
        itemMap
      );

      const updated = await updateEntity(realmId, "Invoice", payload);

      for (const r of rows) {
        await updateRowByIndex(
          realmId,
          TABLE,
          r.rowIndex,
          toRow({
            ...r,
            ID: updated.Id,
            QbModifiedAt: updated.MetaData?.LastUpdatedTime
          })
        );
      }
    }
  }

  console.log("✅ Invoices sync done");
}

module.exports = {
  syncInvoices
};