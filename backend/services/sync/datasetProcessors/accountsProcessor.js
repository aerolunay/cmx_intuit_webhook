const { generateHash } = require("../../../utils/hash");

const {
  ensureTable,
  getTableRowsNormalized,
  addRows,
  updateRowByIndex
} = require("../../excel/graphService");

const { queryQuickBooks } = require("../../qbo/qboApiService");

const TABLE = "Accounts";

const COLUMNS = [
  "ID",
  "Name",
  "AccountType",
  "AccountSubType",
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
    obj.Name || "",
    obj.AccountType || "",
    obj.AccountSubType || ""
  ]);
}

/*
========================================
SAFE DATE (for future use)
========================================
*/
function toMillis(val) {
  if (!val) return null;
  const ms = new Date(val).getTime();
  return Number.isNaN(ms) ? null : ms;
}

/*
========================================
MAP QBO → FLAT
========================================
*/
function mapQbo(a) {
  return {
    ID: String(a.Id || ""),
    Name: a.Name || "",
    AccountType: a.AccountType || "",
    AccountSubType: a.AccountSubType || "",
    QbModifiedAt: a.MetaData?.LastUpdatedTime || ""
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
    Name: v[1] || "",
    AccountType: v[2] || "",
    AccountSubType: v[3] || "",
    Hash: v[4] || "",
    qb_modified_at: v[5] || ""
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
    obj.Name || "",
    obj.AccountType || "",
    obj.AccountSubType || "",
    buildHash(obj),
    obj.QbModifiedAt || obj.qb_modified_at || ""
  ];

  while (row.length < COLUMNS.length) row.push("");
  return row.slice(0, COLUMNS.length);
}

/*
========================================
SYNC ACCOUNTS (READ-ONLY, QBO → EXCEL)
========================================
*/
async function syncAccounts({ realmId }) {
  console.log("🏦 Syncing Accounts...");

  await ensureTable(realmId, TABLE, COLUMNS);

  /*
  ========================================
  STEP 1: LOAD DATA
  ========================================
  */
  const qboRes = await queryQuickBooks(
    realmId,
    "SELECT * FROM Account MAXRESULTS 1000"
  );

  const qbo = (qboRes.Account || []).map(mapQbo);

  const excelRows = await getTableRowsNormalized(realmId, TABLE);
  const excel = excelRows.map(mapExcel);

  const excelMap = new Map(
    excel.filter(x => x.ID).map(x => [String(x.ID), x])
  );

  /*
  ========================================
  STEP 2: INSERT NEW (ID-based only)
  ========================================
  */
  const toInsert = [];

  for (const q of qbo) {
    if (!excelMap.has(String(q.ID))) {
      toInsert.push(toRow(q));
    }
  }

  if (toInsert.length) {
    await addRows(realmId, TABLE, toInsert);
    console.log(`➕ Added ${toInsert.length} accounts`);
  }

  /*
  ========================================
  STEP 3: REFRESH EXCEL (important)
  ========================================
  */
  const refreshedExcel = (await getTableRowsNormalized(
    realmId,
    TABLE
  )).map(mapExcel);

  const refreshedMap = new Map(
    refreshedExcel.filter(x => x.ID).map(x => [String(x.ID), x])
  );

  /*
  ========================================
  STEP 4: UPDATE EXISTING (QBO ALWAYS WINS)
  ========================================
  */
  for (const q of qbo) {
    const e = refreshedMap.get(String(q.ID));
    if (!e) continue;

    const qHash = buildHash(q);
    const eHash = buildHash(e);

    if (qHash === eHash) continue;

    await updateRowByIndex(
      realmId,
      TABLE,
      e.rowIndex,
      toRow(q)
    );

    console.log("🔄 Updated Account:", q.ID);
  }

  console.log("✅ Accounts sync done");
}

module.exports = {
  syncAccounts
};