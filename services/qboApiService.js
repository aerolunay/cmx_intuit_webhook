const axios = require("axios");
const pool = require("../config/db");
const { refreshAccessToken } = require("./tokenService");

async function getValidAccessToken(realmId) {

  const [rows] = await pool.execute(
    "SELECT * FROM qbo_connections WHERE realm_id = ? LIMIT 1",
    [realmId]
  );

  if (!rows.length) {
    throw new Error("No QuickBooks connection found");
  }

  const conn = rows[0];

  const lastUpdated = new Date(conn.updated_at);
  const now = new Date();

  const minutesSinceRefresh = (now - lastUpdated) / 1000 / 60;

  // Refresh before expiration (QuickBooks expires in 60 mins)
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

async function queryQuickBooks(realmId, query) {

  const accessToken = await getValidAccessToken(realmId);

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
}

module.exports = {
  queryQuickBooks
};