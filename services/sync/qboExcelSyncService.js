// services/sync/qboExcelSyncService.js

const pool = require("../../config/db");
const { getCustomers } = require("../qbo/qboApiService");

/*
----------------------------------------
GET MAPPING (UPDATED)
----------------------------------------
*/
async function getMapping(realmId) {

  const [rows] = await pool.execute(
    `
    SELECT realm_id, excel_user, file_id, file_name
    FROM qb_excel_connections
    WHERE realm_id = ?
    LIMIT 1
    `,
    [realmId]
  );

  if (!rows.length) {
    const err = new Error("No Excel mapping found for this QuickBooks account");
    err.code = "EXCEL_MAPPING_NOT_FOUND"; // 🔥 important for consistency
    throw err;
  }

  return rows[0];
}

/*
----------------------------------------
SYNC QB → EXCEL
----------------------------------------
*/
async function syncCustomersToExcel(realmId) {

  // 🔥 STEP 1: GET MAPPING
  const mapping = await getMapping(realmId);

  const excelUser = mapping.excel_user;
  const fileId = mapping.file_id;

  console.log("Using mapping:", mapping);

  // 🔥 STEP 2: GET QB DATA
  const customers = await getCustomers(realmId);

  console.log(`Fetched ${customers.length} customers`);

  // 🔥 STEP 3: SEND TO EXCEL
  await pushCustomersToExcel(customers, excelUser, fileId);

  return {
    success: true,
    count: customers.length
  };
}

module.exports = {
  syncCustomersToExcel
};