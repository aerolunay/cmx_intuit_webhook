const { queryQuickBooks } = require("../qbo/qboApiService");
const { getGraphToken } = require("../excel/excelGraphService");
const { replaceTableRows } = require("../excel/excelBulkWriter");
const syncTables = require("../../config/syncTables");

/*
--------------------------------------------------
GENERIC SYNC FUNCTION
--------------------------------------------------
*/
async function syncTable(realmId, excelUser, fileId, tableName) {

  const graphToken = await getGraphToken(excelUser);

  const table = syncTables[tableName];

  if (!table) {
    console.log(`⚠️ Table config not found: ${tableName}`);
    return;
  }

  const result = await queryQuickBooks(realmId, table.query);

  // ✅ FIXED (NO double QueryResponse)
  const records = result?.[table.entity] || [];

  if (!records.length) {
    console.log(`⚠️ No QB ${tableName} found`);
    return;
  }

  const rows = records.map(table.map);

  await replaceTableRows(
    graphToken,
    excelUser,
    fileId,
    tableName,
    rows
  );

  console.log(`⬇ QB → Excel (${tableName}) refreshed`);
}

/*
--------------------------------------------------
EXPORTS PER TABLE
--------------------------------------------------
*/
async function syncCustomersToExcel(realmId, excelUser, fileId) {
  return syncTable(realmId, excelUser, fileId, "Customers");
}

async function syncAccountsToExcel(realmId, excelUser, fileId) {
  return syncTable(realmId, excelUser, fileId, "Accounts");
}

async function syncInvoicesToExcel(realmId, excelUser, fileId) {
  return syncTable(realmId, excelUser, fileId, "Invoices");
}

async function syncBillsToExcel(realmId, excelUser, fileId) {
  return syncTable(realmId, excelUser, fileId, "Bills");
}

module.exports = {
  syncCustomersToExcel,
  syncAccountsToExcel,
  syncInvoicesToExcel,
  syncBillsToExcel
};