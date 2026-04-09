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

const TABLE = "Customers";

const COLUMNS = [
  "ID",
  "DisplayName",
  "CompanyName",
  "Email",
  "Phone",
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
    obj.DisplayName || "",
    obj.CompanyName || "",
    obj.Email || "",
    obj.Phone || ""
  ]);
}

/*
========================================
MAP QBO → FLAT
========================================
*/
function mapQbo(c) {
  return {
    ID: String(c.Id || ""),
    DisplayName: c.DisplayName || "",
    CompanyName: c.CompanyName || "",
    Email: c.PrimaryEmailAddr?.Address || "",
    Phone: c.PrimaryPhone?.FreeFormNumber || "",
    SyncToken: c.SyncToken || "",
    QbModifiedAt: c.MetaData?.LastUpdatedTime || ""
  };
}

/*
========================================
MAP EXCEL ROW
========================================
*/
function mapExcel(row) {
  const v = row.values || [];

  return {
    rowIndex: row.index,
    ID: String(v[0] || ""),
    DisplayName: v[1] || "",
    CompanyName: v[2] || "",
    Email: v[3] || "",
    Phone: v[4] || "",
    Hash: v[5] || "",
    qb_modified_at: v[6] || ""
  };
}

/*
========================================
TO EXCEL ROW
========================================
*/
function toRow(obj) {
  const row = [
    String(obj.ID || ""),
    obj.DisplayName || "",
    obj.CompanyName || "",
    obj.Email || "",
    obj.Phone || "",
    buildHash(obj),
    obj.QbModifiedAt || obj.qb_modified_at || ""
  ];

  while (row.length < COLUMNS.length) row.push("");
  return row.slice(0, COLUMNS.length);
}

/*
========================================
CREATE PAYLOAD
========================================
*/
function createPayload(e) {
  return {
    DisplayName: e.DisplayName,
    ...(e.CompanyName && { CompanyName: e.CompanyName }),
    ...(e.Email && { PrimaryEmailAddr: { Address: e.Email } }),
    ...(e.Phone && { PrimaryPhone: { FreeFormNumber: e.Phone } })
  };
}

/*
========================================
UPDATE PAYLOAD
========================================
*/
function updatePayload(e, syncToken) {
  return {
    Id: e.ID,
    SyncToken: syncToken,
    sparse: true,
    DisplayName: e.DisplayName,
    ...(e.CompanyName && { CompanyName: e.CompanyName }),
    ...(e.Email && { PrimaryEmailAddr: { Address: e.Email } }),
    ...(e.Phone && { PrimaryPhone: { FreeFormNumber: e.Phone } })
  };
}

/*
========================================
SYNC CUSTOMERS
========================================
*/
async function syncCustomers({ realmId }) {
  console.log("👤 Syncing Customers...");

  await ensureTable(realmId, TABLE, COLUMNS);

  /*
  ========================================
  LOAD DATA
  ========================================
  */
  const qboRes = await queryQuickBooks(
    realmId,
    "SELECT * FROM Customer MAXRESULTS 1000"
  );

  const qbo = (qboRes.Customer || []).map(mapQbo);

  const excelRows = await getTableRowsNormalized(realmId, TABLE);
  const excel = excelRows.map(mapExcel);

  const qboMap = new Map(qbo.map(x => [x.ID, x]));
  const excelMap = new Map(excel.filter(x => x.ID).map(x => [x.ID, x]));

  /*
  ========================================
  QBO → EXCEL (MISSING RECORDS)
  ========================================
  */
  const toInsert = [];

  for (const q of qbo) {
    if (!excelMap.has(q.ID)) {
      toInsert.push(toRow(q));
    }
  }

  if (toInsert.length) {
    await addRows(realmId, TABLE, toInsert);
    console.log(`➕ Added ${toInsert.length} to Excel`);
  }

  /*
  ========================================
  EXCEL → QBO (NEW RECORDS)
  ========================================
  */
  const excelAfterInsert = (await getTableRowsNormalized(realmId, TABLE)).map(mapExcel);

  for (const e of excelAfterInsert) {
    if (!e.ID && e.DisplayName) {
      const created = await createEntity(
        realmId,
        "Customer",
        createPayload(e)
      );

      const mapped = mapQbo(created);

      await updateRowByIndex(
        realmId,
        TABLE,
        e.rowIndex,
        toRow(mapped)
      );

      console.log("🆕 Created in QBO:", mapped.DisplayName);
    }
  }

  /*
  ========================================
  REFRESH DATA
  ========================================
  */
  const freshQbo = (await queryQuickBooks(
    realmId,
    "SELECT * FROM Customer MAXRESULTS 1000"
  )).Customer.map(mapQbo);

  const freshExcel = (await getTableRowsNormalized(
    realmId,
    TABLE
  )).map(mapExcel);

  const freshQboMap = new Map(freshQbo.map(x => [x.ID, x]));
  const freshExcelMap = new Map(freshExcel.filter(x => x.ID).map(x => [x.ID, x]));

  /*
  ========================================
  CONFLICT RESOLUTION (FINAL FIX)
  ========================================
  */
  for (const [id, q] of freshQboMap.entries()) {
    const e = freshExcelMap.get(id);
    if (!e) continue;

    const qHash = buildHash(q);
    const eHash = buildHash(e);

    if (qHash === eHash) continue;

    const qTime = q.QbModifiedAt ? new Date(q.QbModifiedAt).getTime() : 0;
    const eTime = e.qb_modified_at ? new Date(e.qb_modified_at).getTime() : null;

    /*
    ========================================
    NEW OR BLANK EXCEL → PUSH
    ========================================
    */
    if (!eTime) {
      console.log("🆕 Excel missing timestamp → push:", id);

      const updated = await updateEntity(
        realmId,
        "Customer",
        updatePayload(e, q.SyncToken)
      );

      const mapped = mapQbo(updated);

      await updateRowByIndex(
        realmId,
        TABLE,
        e.rowIndex,
        toRow(mapped)
      );

      continue;
    }

    /*
    ========================================
    QB NEWER → QB WINS
    ========================================
    */
    if (qTime > eTime) {
      console.log("⬇️ QB won:", id);

      await updateRowByIndex(
        realmId,
        TABLE,
        e.rowIndex,
        toRow(q)
      );

      continue;
    }

    /*
    ========================================
    EXCEL UPDATED → EXCEL WINS
    ========================================
    */
    if (qTime === eTime && qHash !== eHash) {
      console.log("⬆️ Excel won:", id);

      const updated = await updateEntity(
        realmId,
        "Customer",
        updatePayload(e, q.SyncToken)
      );

      const mapped = mapQbo(updated);

      await updateRowByIndex(
        realmId,
        TABLE,
        e.rowIndex,
        toRow(mapped)
      );

      continue;
    }
  }

  console.log("✅ Customers sync done");
}

module.exports = {
  syncCustomers
};