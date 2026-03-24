//services/excel/excelBulkWriter.js

const axios = require("axios");

/*
--------------------------------------------------
CREATE WORKBOOK SESSION
Required for stable Excel operations
--------------------------------------------------
*/
async function createSession(graphToken, excelUser, fileId) {

  const res = await axios.post(
    `https://graph.microsoft.com/v1.0/users/${excelUser}/drive/items/${fileId}/workbook/createSession`,
    {
      persistChanges: true
    },
    {
      headers: {
        Authorization: `Bearer ${graphToken}`,
        "Content-Type": "application/json"
      }
    }
  );

  return res.data.id;
}

/*
--------------------------------------------------
GET TABLE ROWS
--------------------------------------------------
*/
async function getRows(graphToken, excelUser, fileId, tableName, sessionId) {

  const res = await axios.get(
    `https://graph.microsoft.com/v1.0/users/${excelUser}/drive/items/${fileId}/workbook/tables/${tableName}/rows`,
    {
      headers: {
        Authorization: `Bearer ${graphToken}`,
        "workbook-session-id": sessionId
      }
    }
  );

  return res.data.value || [];
}

/*
--------------------------------------------------
CLEAR TABLE (correct Graph method)
--------------------------------------------------
*/
async function clearTable(graphToken, excelUser, fileId, tableName, sessionId) {

  console.log(`Clearing Excel table: ${tableName}`);

  const rows = await getRows(
    graphToken,
    excelUser,
    fileId,
    tableName,
    sessionId
  );

  if (!rows.length) {
    console.log(`${tableName} already empty`);
    return;
  }

  for (const row of rows.reverse()) {

  await axios.delete(
    `https://graph.microsoft.com/v1.0/users/${excelUser}/drive/items/${fileId}/workbook/tables/${tableName}/rows/itemAt(index=${row.index})`,
    {
      headers: {
        Authorization: `Bearer ${graphToken}`,
        "workbook-session-id": sessionId
      }
    }
  );

  }

  console.log(`${tableName} cleared`);
}

/*
--------------------------------------------------
WRITE ROWS
--------------------------------------------------
*/
async function writeRows(graphToken, excelUser, fileId, tableName, rows, sessionId) {

  if (!rows.length) {
    console.log(`${tableName}: no rows to write`);
    return;
  }

  const BATCH = 200;

  console.log(`Writing ${rows.length} rows to ${tableName}`);

  for (let i = 0; i < rows.length; i += BATCH) {

    const batch = rows.slice(i, i + BATCH);

    await axios.post(
      `https://graph.microsoft.com/v1.0/users/${excelUser}/drive/items/${fileId}/workbook/tables/${tableName}/rows/add`,
      {
        values: batch
      },
      {
        headers: {
          Authorization: `Bearer ${graphToken}`,
          "workbook-session-id": sessionId,
          "Content-Type": "application/json"
        }
      }
    );

    console.log(
      `${tableName}: ${Math.min(i + BATCH, rows.length)} / ${rows.length}`
    );

  }

}

/*
--------------------------------------------------
REPLACE TABLE DATA
--------------------------------------------------
*/
async function replaceTableRows(graphToken, excelUser, fileId, tableName, rows) {

  const sessionId = await createSession(graphToken, excelUser, fileId);

  await clearTable(
    graphToken,
    excelUser,
    fileId,
    tableName,
    sessionId
  );

  await writeRows(
    graphToken,
    excelUser,
    fileId,
    tableName,
    rows,
    sessionId
  );

}

module.exports = {
  replaceTableRows
};