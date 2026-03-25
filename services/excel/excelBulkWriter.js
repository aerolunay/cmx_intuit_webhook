const axios = require("axios");

/* ============================================
   TABLE SCHEMAS
============================================ */
const TABLE_SCHEMAS = {
  Customers: [
    "Id",
    "DisplayName",
    "CompanyName",
    "Email",
    "Phone",
    "Balance",
    "local_hash",
    "last_synced"
  ],
  Accounts: [
    "Id",
    "Name",
    "AccountType",
    "AccountSubType",
    "Classification",
    "Active",
    "local_hash",
    "last_synced"
  ],
  Invoices: [
    "Id",
    "DocNumber",
    "TxnDate",
    "CustomerName",
    "CustomerId",
    "ItemId",
    "Total",
    "Balance",
    "Status",
    "local_hash",
    "last_synced"
  ],
  Bills: [
    "Id",
    "Vendor",
    "TxnDate",
    "DueDate",
    "Total",
    "Balance",
    "local_hash",
    "last_synced"
  ]
};

/* ============================================
   HELPERS
============================================ */
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function columnNumberToName(num) {
  let name = "";

  while (num > 0) {
    const rem = (num - 1) % 26;
    name = String.fromCharCode(65 + rem) + name;
    num = Math.floor((num - 1) / 26);
  }

  return name;
}

/* ============================================
   GENERIC GRAPH REQUEST
============================================ */
async function graphRequest(config, retry = true) {
  try {
    const res = await axios({
      timeout: 20000,
      ...config
    });

    return res.data;
  } catch (err) {
    const status = err.response?.status;

    if ((status === 429 || status === 503) && retry) {
      const retryAfter = err.response?.headers?.["retry-after"];
      const delay = retryAfter ? Number(retryAfter) * 1000 : 3000;

      console.log(`⏳ Graph rate limited → waiting ${delay}ms`);
      await sleep(delay);

      return graphRequest(config, false);
    }

    console.error("❌ Graph API Error:", err.response?.data || err.message);
    throw err;
  }
}

/* ============================================
   CREATE WORKBOOK SESSION
============================================ */
async function createSession(graphToken, excelUser, fileId) {
  const data = await graphRequest({
    method: "POST",
    url: `https://graph.microsoft.com/v1.0/users/${excelUser}/drive/items/${fileId}/workbook/createSession`,
    data: { persistChanges: true },
    headers: {
      Authorization: `Bearer ${graphToken}`,
      "Content-Type": "application/json"
    }
  });

  return data.id;
}

/* ============================================
   WORKSHEETS
============================================ */
async function getWorksheets(graphToken, excelUser, fileId, sessionId) {
  const data = await graphRequest({
    method: "GET",
    url: `https://graph.microsoft.com/v1.0/users/${excelUser}/drive/items/${fileId}/workbook/worksheets`,
    headers: {
      Authorization: `Bearer ${graphToken}`,
      "workbook-session-id": sessionId
    }
  });

  return data.value || [];
}

async function ensureWorksheetExists(graphToken, excelUser, fileId, worksheetName, sessionId) {
  const sheets = await getWorksheets(graphToken, excelUser, fileId, sessionId);
  const existing = sheets.find((s) => s.name === worksheetName);

  if (existing) {
    return existing;
  }

  console.log(`🆕 Creating worksheet: ${worksheetName}`);

  return await graphRequest({
    method: "POST",
    url: `https://graph.microsoft.com/v1.0/users/${excelUser}/drive/items/${fileId}/workbook/worksheets/add`,
    data: { name: worksheetName },
    headers: {
      Authorization: `Bearer ${graphToken}`,
      "workbook-session-id": sessionId,
      "Content-Type": "application/json"
    }
  });
}

/* ============================================
   TABLES
============================================ */
async function getTables(graphToken, excelUser, fileId, sessionId) {
  const data = await graphRequest({
    method: "GET",
    url: `https://graph.microsoft.com/v1.0/users/${excelUser}/drive/items/${fileId}/workbook/tables`,
    headers: {
      Authorization: `Bearer ${graphToken}`,
      "workbook-session-id": sessionId
    }
  });

  return data.value || [];
}

async function getTableByName(graphToken, excelUser, fileId, tableName, sessionId) {
  const tables = await getTables(graphToken, excelUser, fileId, sessionId);
  return tables.find((t) => t.name === tableName) || null;
}

async function getTableWorksheet(graphToken, excelUser, fileId, tableId, sessionId) {
  return await graphRequest({
    method: "GET",
    url: `https://graph.microsoft.com/v1.0/users/${excelUser}/drive/items/${fileId}/workbook/tables/${tableId}/worksheet`,
    headers: {
      Authorization: `Bearer ${graphToken}`,
      "workbook-session-id": sessionId
    }
  });
}

async function findTableOnWorksheet(graphToken, excelUser, fileId, worksheetName, sessionId) {
  const tables = await getTables(graphToken, excelUser, fileId, sessionId);

  for (const table of tables) {
    try {
      const worksheet = await getTableWorksheet(
        graphToken,
        excelUser,
        fileId,
        table.id,
        sessionId
      );

      if (worksheet?.name === worksheetName) {
        return table;
      }
    } catch (_) {}
  }

  return null;
}

async function renameTable(graphToken, excelUser, fileId, tableId, newName, sessionId) {
  return await graphRequest({
    method: "PATCH",
    url: `https://graph.microsoft.com/v1.0/users/${excelUser}/drive/items/${fileId}/workbook/tables/${tableId}`,
    data: { name: newName },
    headers: {
      Authorization: `Bearer ${graphToken}`,
      "workbook-session-id": sessionId,
      "Content-Type": "application/json"
    }
  });
}

/* ============================================
   RANGE WRITE
============================================ */
async function writeRangeValues(
  graphToken,
  excelUser,
  fileId,
  worksheetName,
  address,
  values,
  sessionId
) {
  await graphRequest({
    method: "PATCH",
    url: `https://graph.microsoft.com/v1.0/users/${excelUser}/drive/items/${fileId}/workbook/worksheets('${encodeURIComponent(worksheetName)}')/range(address='${address}')`,
    data: { values },
    headers: {
      Authorization: `Bearer ${graphToken}`,
      "workbook-session-id": sessionId,
      "Content-Type": "application/json"
    }
  });
}

/* ============================================
   ENSURE TABLE EXISTS
============================================ */
async function ensureTableExists(graphToken, excelUser, fileId, tableName, sessionId) {
  const headers = TABLE_SCHEMAS[tableName];

  if (!headers) {
    throw new Error(`No schema found for table: ${tableName}`);
  }

  let existing = await getTableByName(graphToken, excelUser, fileId, tableName, sessionId);

  if (existing) {
    return existing;
  }

  await ensureWorksheetExists(graphToken, excelUser, fileId, tableName, sessionId);

  const worksheetTable = await findTableOnWorksheet(
    graphToken,
    excelUser,
    fileId,
    tableName,
    sessionId
  );

  if (worksheetTable) {
    console.log(`♻️ Reusing existing worksheet table "${worksheetTable.name}" on sheet "${tableName}"`);

    if (worksheetTable.name !== tableName) {
      await renameTable(
        graphToken,
        excelUser,
        fileId,
        worksheetTable.id,
        tableName,
        sessionId
      );
      await sleep(500);
    }

    const renamed = await getTableByName(graphToken, excelUser, fileId, tableName, sessionId);
    if (renamed) {
      return renamed;
    }
  }

  console.log(`🆕 Table not found. Creating table: ${tableName}`);

  const lastCol = columnNumberToName(headers.length);
  const blankRow = new Array(headers.length).fill("");

  await writeRangeValues(
    graphToken,
    excelUser,
    fileId,
    tableName,
    `A1:${lastCol}2`,
    [headers, blankRow],
    sessionId
  );

  await sleep(500);

  await graphRequest({
    method: "POST",
    url: `https://graph.microsoft.com/v1.0/users/${excelUser}/drive/items/${fileId}/workbook/tables/add`,
    data: {
      address: `${tableName}!A1:${lastCol}2`,
      hasHeaders: true
    },
    headers: {
      Authorization: `Bearer ${graphToken}`,
      "workbook-session-id": sessionId,
      "Content-Type": "application/json"
    }
  });

  await sleep(1000);

  existing = await getTableByName(graphToken, excelUser, fileId, tableName, sessionId);

  if (!existing) {
    throw new Error(`Table was created but could not be reloaded: ${tableName}`);
  }

  console.log(`✅ Table created: ${tableName} (id: ${existing.id})`);
  return existing;
}

/* ============================================
   GET TABLE ROWS
============================================ */
async function getRows(graphToken, excelUser, fileId, tableName, sessionId) {
  const table = await ensureTableExists(graphToken, excelUser, fileId, tableName, sessionId);

  const data = await graphRequest({
    method: "GET",
    url: `https://graph.microsoft.com/v1.0/users/${excelUser}/drive/items/${fileId}/workbook/tables/${table.id}/rows`,
    headers: {
      Authorization: `Bearer ${graphToken}`,
      "workbook-session-id": sessionId
    }
  });

  return data.value || [];
}

/* ============================================
   UPDATE SINGLE ROW
============================================ */
async function updateRowByIndex(
  graphToken,
  excelUser,
  fileId,
  tableName,
  index,
  values,
  sessionId
) {
  const table = await ensureTableExists(graphToken, excelUser, fileId, tableName, sessionId);

  await graphRequest({
    method: "PATCH",
    url: `https://graph.microsoft.com/v1.0/users/${excelUser}/drive/items/${fileId}/workbook/tables/${table.id}/rows/itemAt(index=${index})`,
    data: { values: [values] },
    headers: {
      Authorization: `Bearer ${graphToken}`,
      "workbook-session-id": sessionId,
      "Content-Type": "application/json"
    }
  });
}

/* ============================================
   APPEND ROWS ONLY
============================================ */
async function writeRows(graphToken, excelUser, fileId, tableName, rows, sessionId) {
  const table = await ensureTableExists(graphToken, excelUser, fileId, tableName, sessionId);

  if (!rows.length) {
    console.log(`${tableName}: no rows to write`);
    return;
  }

  const BATCH = 100;

  console.log(`Writing ${rows.length} rows to ${tableName}`);

  for (let i = 0; i < rows.length; i += BATCH) {
    const batch = rows.slice(i, i + BATCH);

    await graphRequest({
      method: "POST",
      url: `https://graph.microsoft.com/v1.0/users/${excelUser}/drive/items/${fileId}/workbook/tables/${table.id}/rows/add`,
      data: { values: batch },
      headers: {
        Authorization: `Bearer ${graphToken}`,
        "workbook-session-id": sessionId,
        "Content-Type": "application/json"
      }
    });

    console.log(`${tableName}: ${Math.min(i + BATCH, rows.length)} / ${rows.length}`);
    await sleep(200);
  }
}

module.exports = {
  getRows,
  createSession,
  updateRowByIndex,
  ensureTableExists,
  writeRows
};