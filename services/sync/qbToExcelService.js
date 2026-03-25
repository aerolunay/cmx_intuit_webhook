const { queryQuickBooks } = require("../qbo/qboApiService");
const { getGraphToken } = require("../excel/excelGraphService");
const {
  getRows,
  createSession,
  ensureTableExists,
  writeRows
} = require("../excel/excelBulkWriter");

const syncTables = require("../../config/syncTables");

function safe(v) {
  return v == null ? "" : String(v).trim();
}

function rowHasAnyValue(row) {
  const values = row?.values?.[0] || [];
  return values.some((v) => safe(v) !== "");
}

function countRealRows(rows) {
  return rows.filter(rowHasAnyValue).length;
}

async function syncTableIfEmpty(realmId, excelUser, fileId, tableName) {
  const graphToken = await getGraphToken(excelUser);
  const sessionId = await createSession(graphToken, excelUser, fileId);

  const table = syncTables[tableName];

  if (!table) {
    console.log(`⚠️ Table config not found: ${tableName}`);
    return { synced: false, reason: "missing_table_config" };
  }

  await ensureTableExists(graphToken, excelUser, fileId, tableName, sessionId);

  const existingRows = await getRows(
    graphToken,
    excelUser,
    fileId,
    tableName,
    sessionId
  );

  const realRowCount = countRealRows(existingRows);

  if (realRowCount > 0) {
    console.log(`ℹ️ ${tableName} already has data (${realRowCount} rows) → skipping QB write`);
    return { synced: false, reason: "excel_has_data", count: realRowCount };
  }

  const result = await queryQuickBooks(realmId, table.query);

  const records =
    result?.[table.entity] ||
    result?.QueryResponse?.[table.entity] ||
    [];

  console.log(`📥 QB ${tableName} records: ${records.length}`);

  if (!records.length) {
    console.log(`⚠️ QB returned 0 records for ${tableName} → nothing to write`);
    return { synced: false, reason: "no_qb_records" };
  }

  const rows = records.map(table.map);

  if (!rows.length) {
    console.log(`⚠️ Mapping produced 0 rows for ${tableName} → nothing to write`);
    return { synced: false, reason: "no_mapped_rows" };
  }

  await writeRows(
    graphToken,
    excelUser,
    fileId,
    tableName,
    rows,
    sessionId
  );

  console.log(`⬇ QB → Excel (${tableName}) inserted (${rows.length} rows)`);
  return { synced: true, count: rows.length };
}

async function syncCustomersToExcel(realmId, excelUser, fileId) {
  return syncTableIfEmpty(realmId, excelUser, fileId, "Customers");
}

async function syncAccountsToExcel(realmId, excelUser, fileId) {
  return syncTableIfEmpty(realmId, excelUser, fileId, "Accounts");
}

async function syncInvoicesToExcel(realmId, excelUser, fileId) {
  return syncTableIfEmpty(realmId, excelUser, fileId, "Invoices");
}

async function syncBillsToExcel(realmId, excelUser, fileId) {
  return syncTableIfEmpty(realmId, excelUser, fileId, "Bills");
}

module.exports = {
  syncCustomersToExcel,
  syncAccountsToExcel,
  syncInvoicesToExcel,
  syncBillsToExcel
};