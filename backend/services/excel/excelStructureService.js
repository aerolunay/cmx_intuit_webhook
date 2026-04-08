const axios = require("axios");
const datasetRegistry = require("../qbo/datasetRegistry");

/*
========================================
GET EXCEL TABLES
========================================
*/
async function getExistingTables(graphToken, fileId) {
  const res = await axios.get(
    `https://graph.microsoft.com/v1.0/me/drive/items/${fileId}/workbook/tables`,
    {
      headers: {
        Authorization: `Bearer ${graphToken}`
      }
    }
  );

  return res.data.value || [];
}

/*
========================================
CREATE TABLE
========================================
*/
async function createTable(graphToken, fileId, tableName, columns) {

  console.log(`🧱 Creating table: ${tableName}`);

  // Create table with headers
  const res = await axios.post(
    `https://graph.microsoft.com/v1.0/me/drive/items/${fileId}/workbook/tables/add`,
    {
      address: `${tableName}!A1:${String.fromCharCode(64 + columns.length)}1`,
      hasHeaders: true
    },
    {
      headers: {
        Authorization: `Bearer ${graphToken}`,
        "Content-Type": "application/json"
      }
    }
  );

  const tableId = res.data.name;

  // Add header row
  await axios.post(
    `https://graph.microsoft.com/v1.0/me/drive/items/${fileId}/workbook/tables/${tableId}/rows/add`,
    {
      values: [columns]
    },
    {
      headers: {
        Authorization: `Bearer ${graphToken}`
      }
    }
  );

  return tableId;
}

/*
========================================
INITIALIZE EXCEL STRUCTURE
========================================
*/
async function initializeExcel(graphToken, fileId, datasets) {

  console.log("🚀 Initializing Excel structure...");

  const existingTables = await getExistingTables(graphToken, fileId);
  const existingNames = existingTables.map(t => t.name);

  for (const dataset of datasets) {

    const config = datasetRegistry[dataset];

    if (!config) {
      console.warn(`⚠️ No dataset config found for ${dataset}`);
      continue;
    }

    const tableName = dataset;
    const columns = config.columns;

    // Skip if already exists
    if (existingNames.includes(tableName)) {
      console.log(`✅ Table already exists: ${tableName}`);
      continue;
    }

    try {
      await createTable(graphToken, fileId, tableName, columns);
    } catch (err) {
      console.error(`❌ Failed creating table ${tableName}:`, err.message);
    }
  }

  console.log("✅ Excel structure ready");
}

module.exports = {
  initializeExcel
};