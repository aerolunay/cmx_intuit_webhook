const axios = require("axios");
const pool = require("../config/db");
const { refreshAccessToken } = require("./tokenService");

/*
--------------------------------------------------
Get Valid Access Token
--------------------------------------------------
*/
async function getValidAccessToken(realmId) {

  const [rows] = await pool.execute(
    "SELECT * FROM qbo_connections WHERE realm_id = ? LIMIT 1",
    [realmId]
  );

  if (!rows.length) {
    throw new Error("No QuickBooks connection found");
  }

  const conn = rows[0];

  const lastUpdated = conn.updated_at
    ? new Date(conn.updated_at)
    : new Date(conn.created_at);

  const now = new Date();

  const minutesSinceRefresh = (now - lastUpdated) / 1000 / 60;

  // QuickBooks access tokens expire in 60 minutes
  if (minutesSinceRefresh > 55) {

    console.log("Refreshing QuickBooks access token...");

    const newAccessToken = await refreshAccessToken(
      realmId,
      conn.refresh_token
    );

    return newAccessToken;
  }

  return conn.access_token;
}


/*
--------------------------------------------------
Single Query (Raw QuickBooks Query)
--------------------------------------------------
*/
async function queryQuickBooks(realmId, query) {

  const accessToken = await getValidAccessToken(realmId);

  try {

    const response = await axios.get(
      `${process.env.QBO_API_BASE}/v3/company/${realmId}/query`,
      {
        params: {
          query,
          minorversion: 75
        },
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: "application/json"
        }
      }
    );

    return response.data;

  } catch (error) {

    console.error(
      "QuickBooks API Error:",
      JSON.stringify(error.response?.data || error.message, null, 2)
    );

    throw error;
  }
}


/*
--------------------------------------------------
Auto Pagination Helper
--------------------------------------------------
Pulls ALL records regardless of QuickBooks limit
--------------------------------------------------
*/
async function queryQuickBooksAll(realmId, baseQuery) {

  const pageSize = 1000;
  let startPosition = 1;
  let allRecords = [];

  while (true) {

    const pagedQuery =
      `${baseQuery} STARTPOSITION ${startPosition} MAXRESULTS ${pageSize}`;

    const data = await queryQuickBooks(realmId, pagedQuery);

    const entityKey = Object.keys(data.QueryResponse || {})
      .find(k => Array.isArray(data.QueryResponse[k]));

    const records = data.QueryResponse?.[entityKey] || [];

    allRecords = allRecords.concat(records);

    if (records.length < pageSize) {
      break;
    }

    startPosition += pageSize;

  }

  return allRecords;
}


module.exports = {
  queryQuickBooks,
  queryQuickBooksAll
};