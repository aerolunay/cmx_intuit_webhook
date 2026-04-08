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

const TABLE = "Bills";

const COLUMNS = [
  "BillNo",
  "ID",
  "Vendor",
  "Account",
  "Amount",
  "Hash",
  "qb_modified_at"
];

/*
========================================
HASH
========================================
*/
function buildHash(obj) {
  return generateHash([
    obj.BillNo || "",
    obj.Vendor || "",
    obj.Account || "",
    obj.Amount || ""
  ]);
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
    BillNo: v[0] || "",
    ID: String(v[1] || ""),
    Vendor: v[2] || "",
    Account: v[3] || "",
    Amount: Number(v[4] || 0),
    Hash: v[5] || "",
    qb_modified_at: v[6] || ""
  };
}

/*
========================================
MAP QBO → MULTI ROWS
========================================
*/
function mapQboBillToRows(bill) {
  const billNo = bill.DocNumber || "";
  const billId = String(bill.Id || "");
  const vendor = bill.VendorRef?.name || "";
  const qbModifiedAt = bill.MetaData?.LastUpdatedTime || "";

  const lines = (bill.Line || []).filter(
    l => l.DetailType === "AccountBasedExpenseLineDetail"
  );

  if (!lines.length) {
    return [{
      BillNo: billNo,
      ID: billId,
      Vendor: vendor,
      Account: "",
      Amount: Number(bill.TotalAmt || 0),
      QbModifiedAt: qbModifiedAt
    }];
  }

  return lines.map(line => ({
    BillNo: billNo,
    ID: billId,
    Vendor: vendor,
    Account: line.AccountBasedExpenseLineDetail?.AccountRef?.name || "",
    Amount: Number(line.Amount || 0),
    QbModifiedAt: qbModifiedAt
  }));
}

/*
========================================
TO ROW
========================================
*/
function toRow(obj) {
  return [
    obj.BillNo || "",
    String(obj.ID || ""),
    obj.Vendor || "",
    obj.Account || "",
    obj.Amount || "",
    buildHash(obj),
    obj.QbModifiedAt || obj.qb_modified_at || ""
  ];
}

/*
========================================
GROUP
========================================
*/
function groupBills(rows) {
  const map = {};
  for (const r of rows) {
    if (!r.BillNo) continue;
    if (!map[r.BillNo]) map[r.BillNo] = [];
    map[r.BillNo].push(r);
  }
  return map;
}

/*
========================================
LOOKUPS
========================================
*/
async function getVendorMap(realmId) {
  const res = await queryQuickBooks(
    realmId,
    "SELECT * FROM Vendor MAXRESULTS 1000"
  );

  const map = {};
  (res.Vendor || []).forEach(v => {
    map[v.DisplayName] = v.Id;
  });

  return map;
}

async function getAccountMap(realmId) {
  const res = await queryQuickBooks(
    realmId,
    "SELECT * FROM Account MAXRESULTS 1000"
  );

  const map = {};
  (res.Account || []).forEach(a => {
    map[a.Name] = a.Id;
  });

  return map;
}

/*
========================================
ENSURE VENDOR
========================================
*/
async function ensureVendor(realmId, name, vendorMap) {
  if (!name) throw new Error("Vendor is required");

  if (vendorMap[name]) return vendorMap[name];

  const created = await createEntity(realmId, "Vendor", {
    DisplayName: name
  });

  vendorMap[name] = created.Id;
  return created.Id;
}

/*
========================================
BUILD CREATE PAYLOAD
========================================
*/
async function buildCreatePayload(realmId, rows, vendorMap, accountMap) {
  const vendorId = await ensureVendor(realmId, rows[0].Vendor, vendorMap);

  const lines = rows.map(r => {
    const accountId = accountMap[r.Account];
    if (!accountId) throw new Error(`Account not found: ${r.Account}`);

    return {
      Amount: r.Amount,
      DetailType: "AccountBasedExpenseLineDetail",
      AccountBasedExpenseLineDetail: {
        AccountRef: { value: accountId }
      }
    };
  });

  return {
    DocNumber: rows[0].BillNo,
    VendorRef: { value: vendorId },
    Line: lines
  };
}

/*
========================================
BUILD UPDATE PAYLOAD
========================================
*/
async function buildUpdatePayload(realmId, rows, qboBill, vendorMap, accountMap) {
  const vendorId = await ensureVendor(realmId, rows[0].Vendor, vendorMap);

  const lines = rows.map(r => {
    const accountId = accountMap[r.Account];
    if (!accountId) throw new Error(`Account not found: ${r.Account}`);

    return {
      Amount: r.Amount,
      DetailType: "AccountBasedExpenseLineDetail",
      AccountBasedExpenseLineDetail: {
        AccountRef: { value: accountId }
      }
    };
  });

  return {
    Id: qboBill.Id,
    SyncToken: qboBill.SyncToken,
    sparse: false,
    VendorRef: { value: vendorId },
    Line: lines
  };
}

/*
========================================
SYNC BILLS
========================================
*/
async function syncBills({ realmId }) {
  console.log("💸 Syncing Bills...");

  await ensureTable(realmId, TABLE, COLUMNS);

  const vendorMap = await getVendorMap(realmId);
  const accountMap = await getAccountMap(realmId);

  const qboRes = await queryQuickBooks(
    realmId,
    "SELECT * FROM Bill MAXRESULTS 1000"
  );

  const qboBills = qboRes.Bill || [];
  const qboRows = qboBills.flatMap(mapQboBillToRows);

  const excelRows = await getTableRowsNormalized(realmId, TABLE);
  const excel = excelRows.map(mapExcel);

  const excelIds = new Set(excel.map(e => e.ID));
  const excelHashes = new Set(excel.map(e => buildHash(e)));

  /*
  ========================================
  QBO → EXCEL
  ========================================
  */
  const toInsert = [];

  for (const q of qboRows) {
    if (!excelIds.has(q.ID) && !excelHashes.has(buildHash(q))) {
      toInsert.push(toRow(q));
    }
  }

  if (toInsert.length) {
    await addRows(realmId, TABLE, toInsert);
    console.log(`➕ Added ${toInsert.length} bill rows`);
  }

  /*
  ========================================
  REFRESH + GROUP
  ========================================
  */
  const latest = (await getTableRowsNormalized(realmId, TABLE)).map(mapExcel);
  const grouped = groupBills(latest);

  const qboMap = new Map(qboBills.map(b => [String(b.Id), b]));

  /*
  ========================================
  CREATE + UPDATE
  ========================================
  */
  for (const [billNo, rows] of Object.entries(grouped)) {

    const existing = rows.find(r => r.ID);

    /*
    ========================================
    CREATE
    ========================================
    */
    if (!existing) {
      const payload = await buildCreatePayload(
        realmId,
        rows,
        vendorMap,
        accountMap
      );

      const created = await createEntity(realmId, "Bill", payload);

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

      console.log("🆕 Created Bill:", created.Id);
      continue;
    }

    /*
    ========================================
    UPDATE
    ========================================
    */
    const qboBill = qboMap.get(existing.ID);
    if (!qboBill) continue;

    const qboRows = mapQboBillToRows(qboBill);

    const excelSig = generateHash(rows.map(r => [r.Account, r.Amount]));
    const qboSig = generateHash(qboRows.map(r => [r.Account, r.Amount]));

    if (excelSig === qboSig) continue;

    const qboTime = new Date(qboBill.MetaData?.LastUpdatedTime || 0).getTime();
    const excelTime = new Date(existing.qb_modified_at || 0).getTime();

    if (qboTime > excelTime) {
      for (let i = 0; i < Math.min(rows.length, qboRows.length); i++) {
        await updateRowByIndex(
          realmId,
          TABLE,
          rows[i].rowIndex,
          toRow(qboRows[i])
        );
      }
      console.log("⬇️ QBO won (Bill):", existing.ID);
    } else {
      const payload = await buildUpdatePayload(
        realmId,
        rows,
        qboBill,
        vendorMap,
        accountMap
      );

      const updated = await updateEntity(realmId, "Bill", payload);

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

      console.log("⬆️ Excel updated Bill:", updated.Id);
    }
  }

  console.log("✅ Bills sync done");
}

module.exports = {
  syncBills
};