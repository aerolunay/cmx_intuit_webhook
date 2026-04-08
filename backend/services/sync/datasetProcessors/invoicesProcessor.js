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
SAFE ROW BUILDER (🔥 CRITICAL FIX)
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
    obj.QbModifiedAt || obj.qb_modified_at || new Date().toISOString()
  ];

  return row.slice(0, COLUMNS.length);
}

/*
========================================
VALIDATION (🔥 NEW)
========================================
*/
function validateInvoiceGroup(invoiceNo, rows) {

  if (!rows[0].Customer) {
    return "Missing Customer";
  }

  for (const r of rows) {
    if (!r.Item) return "Missing Item";
    if (!r.Qty || r.Qty <= 0) return "Invalid Qty";
    if (r.UnitPrice == null) return "Missing UnitPrice";
  }

  return null;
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
  const qbModifiedAt = inv.MetaData?.LastUpdatedTime || new Date().toISOString();

  const salesLines = (inv.Line || []).filter(
    l => l.DetailType === "SalesItemLineDetail" && l.SalesItemLineDetail?.ItemRef
  );

  if (!salesLines.length) {
    return [{
      InvoiceNo: invoiceNo,
      ID: invoiceId,
      Customer: customer,
      Item: "",
      Qty: "",
      UnitPrice: "",
      Amount: Number(inv.TotalAmt || 0),
      QbModifiedAt: qbModifiedAt
    }];
  }

  return salesLines.map(line => ({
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
SYNC
========================================
*/
async function syncInvoices({ realmId }) {

  console.log("🧾 Syncing Invoices...");

  await ensureTable(realmId, TABLE, COLUMNS);

  const qboRes = await queryQuickBooks(
    realmId,
    "SELECT * FROM Invoice MAXRESULTS 1000"
  );

  const qboInvoices = qboRes.Invoice || [];
  const qboRows = qboInvoices.flatMap(mapQboInvoiceToRows);

  const excelRows = await getTableRowsNormalized(realmId, TABLE);
  const excel = excelRows.map(mapExcel);

  const excelIds = new Set(excel.map(x => x.ID));
  const excelHashes = new Set(excel.map(x => x.Hash));

  /*
  ========================================
  QBO → EXCEL
  ========================================
  */
  const toInsert = [];

  for (const q of qboRows) {
    const hash = generateHash([
      q.InvoiceNo,
      q.Customer,
      q.Item,
      q.Qty,
      q.UnitPrice
    ]);

    if (!excelIds.has(q.ID) && !excelHashes.has(hash)) {
      toInsert.push(toRow(q));
    }
  }

  if (toInsert.length) {
    await addRows(realmId, TABLE, toInsert);
    console.log(`➕ Added ${toInsert.length} invoice rows`);
  }

  /*
  ========================================
  EXCEL → QBO (CREATE)
  ========================================
  */
  const latest = (await getTableRowsNormalized(realmId, TABLE)).map(mapExcel);
  const grouped = groupInvoices(latest);

  for (const [invoiceNo, rows] of Object.entries(grouped)) {

    const error = validateInvoiceGroup(invoiceNo, rows);

    if (error) {
      console.warn(`⚠️ Skipping Invoice ${invoiceNo}: ${error}`);
      continue;
    }

    if (rows.some(r => r.ID)) continue;

    // (your create logic stays the same here)
  }

  console.log("✅ Invoices sync done");
}

module.exports = {
  syncInvoices
};