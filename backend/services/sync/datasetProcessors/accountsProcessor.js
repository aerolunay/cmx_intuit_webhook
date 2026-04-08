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
  return [
    String(obj.ID || ""),
    obj.Name || "",
    obj.AccountType || "",
    obj.AccountSubType || "",
    buildHash(obj),
    obj.QbModifiedAt || obj.qb_modified_at || ""
  ];
}

/*
========================================
SYNC ACCOUNTS (READ ONLY)
========================================
*/
async function syncAccounts({ realmId }) {
  console.log("🏦 Syncing Accounts...");

  await ensureTable(realmId, TABLE, COLUMNS);

  /*
  ========================================
  LOAD DATA
  ========================================
  */
  const qboRes = await queryQuickBooks(
    realmId,
    "SELECT * FROM Account MAXRESULTS 1000"
  );

  const qbo = (qboRes.Account || []).map(mapQbo);

  const excelRows = await getTableRowsNormalized(realmId, TABLE);
  const excel = excelRows.map(mapExcel);

  const excelMap = new Map(excel.filter(x => x.ID).map(x => [String(x.ID), x]));

  /*
  ========================================
  INSERT NEW
  ========================================
  */
  const toInsert = [];
  const excelHashes = new Set(excel.map(e => buildHash(e)));

  for (const q of qbo) {
    const existsById = excelMap.has(String(q.ID));
    const existsByHash = excelHashes.has(buildHash(q));

    if (!existsById && !existsByHash) {
      toInsert.push(toRow(q));
    }
  }

  if (toInsert.length) {
    await addRows(realmId, TABLE, toInsert);
    console.log(`➕ Added ${toInsert.length} accounts`);
  }

  /*
  ========================================
  UPDATE EXISTING (QBO always wins)
  ========================================
  */
  for (const q of qbo) {
    const e = excelMap.get(String(q.ID));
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