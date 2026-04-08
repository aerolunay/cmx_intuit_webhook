const axios = require("axios");
const qs = require("qs");
const pool = require("../core/db");

const GRAPH_BASE = "https://graph.microsoft.com/v1.0";
const AUTH_BASE = "https://login.microsoftonline.com/common";

function getExcelColumnName(columnNumber) {
  let dividend = columnNumber;
  let columnName = "";

  while (dividend > 0) {
    let modulo = (dividend - 1) % 26;
    columnName = String.fromCharCode(65 + modulo) + columnName;
    dividend = Math.floor((dividend - modulo) / 26);
  }

  return columnName;
}

/*
========================================
GET CONNECTION BY REALM
========================================
*/
async function getConnection(realmId) {
  const [rows] = await pool.execute(
    `SELECT * FROM qb_excel_connections WHERE realm_id = ? LIMIT 1`,
    [realmId]
  );

  if (!rows.length) {
    throw new Error("No Excel connection found for this realm");
  }

  return rows[0];
}

/*
========================================
REFRESH TOKEN
========================================
*/
async function refreshAccessToken(connection) {
  console.log("🔄 Refreshing Microsoft token...");

  const response = await axios.post(
    `${AUTH_BASE}/oauth2/v2.0/token`,
    qs.stringify({
      client_id: process.env.GRAPH_CLIENT_ID,
      client_secret: process.env.GRAPH_CLIENT_SECRET,
      grant_type: "refresh_token",
      refresh_token: connection.refresh_token,
      scope: "openid profile email offline_access User.Read Files.ReadWrite"
    }),
    {
      headers: {
        "Content-Type": "application/x-www-form-urlencoded"
      }
    }
  );

  const tokenData = response.data;

  await pool.execute(
    `
    UPDATE qb_excel_connections
    SET access_token = ?, refresh_token = ?, expires_in = ?, updated_at = NOW()
    WHERE realm_id = ?
    `,
    [
      tokenData.access_token,
      tokenData.refresh_token,
      tokenData.expires_in,
      connection.realm_id
    ]
  );

  return tokenData.access_token;
}

/*
========================================
GET VALID TOKEN
========================================
*/
async function getValidAccessToken(realmId) {
  const connection = await getConnection(realmId);

  const now = Date.now();
  const updatedAt = new Date(connection.updated_at).getTime();
  const expiresInMs = (connection.expires_in || 3600) * 1000;

  if (now - updatedAt > expiresInMs - 5 * 60 * 1000) {
    return await refreshAccessToken(connection);
  }

  return connection.access_token;
}

/*
========================================
GRAPH REQUEST
========================================
*/
async function graphRequest(realmId, method, url, data = null) {
  const token = await getValidAccessToken(realmId);

  try {
    const res = await axios({
      method,
      url: `${GRAPH_BASE}${url}`,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      data,
      timeout: 30000
    });

    return res.data;

  } catch (err) {
    console.error("❌ GRAPH ERROR:");
    console.error("URL:", url);
    console.error("STATUS:", err.response?.status);
    console.error("DATA:", JSON.stringify(err.response?.data, null, 2));
    throw new Error(
      err.response?.data?.error?.message || "Graph request failed"
    );
  }
}

/*
========================================
GET TABLES
========================================
*/
async function getWorkbookTables(realmId) {
  const conn = await getConnection(realmId);

  return graphRequest(
    realmId,
    "GET",
    `/drives/${conn.drive_id}/items/${conn.file_id}/workbook/tables`
  );
}

/*
========================================
GET TABLE ROWS
========================================
*/
async function getTableRows(realmId, tableName) {
  const conn = await getConnection(realmId);

  return graphRequest(
    realmId,
    "GET",
    `/drives/${conn.drive_id}/items/${conn.file_id}/workbook/tables('${tableName}')/rows`
  );
}

/*
========================================
NORMALIZE ROWS
========================================
*/
async function getTableRowsNormalized(realmId, tableName) {
  const raw = await getTableRows(realmId, tableName);
  const rows = raw?.value || [];

  return rows.map((row, index) => ({
    index,
    values: row.values?.[0] || []
  }));
}

/*
========================================
ADD ROWS
========================================
*/
async function addRows(realmId, tableName, values) {
  const conn = await getConnection(realmId);

  return graphRequest(
    realmId,
    "POST",
    `/drives/${conn.drive_id}/items/${conn.file_id}/workbook/tables('${tableName}')/rows/add`,
    { values }
  );
}

/*
========================================
UPDATE ROW BY INDEX
========================================
*/
async function updateRowByIndex(realmId, tableName, index, values) {
  const conn = await getConnection(realmId);

  return graphRequest(
    realmId,
    "PATCH",
    `/drives/${conn.drive_id}/items/${conn.file_id}/workbook/tables('${tableName}')/rows/itemAt(index=${index})`,
    { values: [values] }
  );
}

/*
========================================
ENSURE WORKSHEET (PER DATASET)
========================================
*/
async function ensureWorksheet(realmId, sheetName) {
  const conn = await getConnection(realmId);

  const sheets = await graphRequest(
    realmId,
    "GET",
    `/drives/${conn.drive_id}/items/${conn.file_id}/workbook/worksheets`
  );

  const exists = sheets.value?.find(s => s.name === sheetName);

  if (exists) return sheetName;

  console.log("🆕 Creating worksheet:", sheetName);

  await graphRequest(
    realmId,
    "POST",
    `/drives/${conn.drive_id}/items/${conn.file_id}/workbook/worksheets/add`,
    { name: sheetName }
  );

  return sheetName;
}

/*
========================================
CREATE TABLE (PER SHEET)
========================================
*/
async function createTable(realmId, tableName, columns) {
  const conn = await getConnection(realmId);

  // 🔥 Each dataset gets its own sheet
  const sheetName = await ensureWorksheet(realmId, tableName);

  const endColumn = getExcelColumnName(columns.length);
  const address = `${sheetName}!A1:${endColumn}1`;

  console.log("📐 Creating table:", tableName, "on sheet:", sheetName);

  const created = await graphRequest(
    realmId,
    "POST",
    `/drives/${conn.drive_id}/items/${conn.file_id}/workbook/worksheets('${sheetName}')/tables/add`,
    {
      address,
      hasHeaders: true
    }
  );

  const tableId = created.id;

  await graphRequest(
    realmId,
    "PATCH",
    `/drives/${conn.drive_id}/items/${conn.file_id}/workbook/tables('${tableId}')`,
    { name: tableName }
  );

  console.log(`✅ Table created on sheet: ${sheetName}`);

  return true;
}

/*
========================================
UPDATE HEADER
========================================
*/
async function updateHeaderRow(realmId, tableName, columns) {
  const conn = await getConnection(realmId);

  return graphRequest(
    realmId,
    "PATCH",
    `/drives/${conn.drive_id}/items/${conn.file_id}/workbook/tables('${tableName}')/headerRowRange`,
    { values: [columns] }
  );
}

/*
========================================
ENSURE TABLE (SAFE - NO DELETE)
========================================
*/
async function ensureTable(realmId, tableName, columns) {
  console.log(`🔍 Checking table: ${tableName}`);

  let tables;

  try {
    tables = await getWorkbookTables(realmId);
  } catch {
    throw new Error("Unable to fetch workbook tables");
  }

  const exists = tables?.value?.find(t => t.name === tableName);

  if (!exists) {
    console.log(`🆕 Creating table: ${tableName}`);

    await createTable(realmId, tableName, columns);
    await updateHeaderRow(realmId, tableName, columns);

    return { created: true, validated: true };
  }

  console.log(`✅ Table exists: ${tableName}`);

  return { created: false, validated: true };
}

module.exports = {
  getValidAccessToken,
  graphRequest,
  getWorkbookTables,
  getTableRows,
  getTableRowsNormalized,  
  addRows,
  updateRowByIndex,       
  createTable,
  updateHeaderRow,
  ensureTable,
  ensureWorksheet
};