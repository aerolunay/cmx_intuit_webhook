const axios = require("axios");
const pool = require("../core/db");

/*
========================================
GET VALID ACCESS TOKEN
========================================
*/
async function getQboAccessToken(realmId) {

  const [rows] = await pool.execute(
    `
    SELECT access_token
    FROM qbo_connections
    WHERE realm_id = ?
    LIMIT 1
    `,
    [realmId]
  );

  if (!rows.length) {
    throw new Error("No QBO connection found");
  }

  return rows[0].access_token;
}

/*
========================================
QUERY QBO
========================================
*/
async function queryQuickBooks(realmId, query) {

  const token = await getQboAccessToken(realmId);

  const res = await axios.get(
    `${process.env.QBO_API_BASE}/v3/company/${realmId}/query`,
    {
      params: { query },
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json"
      }
    }
  );

  return res.data.QueryResponse;
}

module.exports = {
  queryQuickBooks
};