const axios = require("axios");
const qs = require("qs");
const pool = require("../config/db");

async function refreshAccessToken(realmId, refreshToken) {

  const auth = Buffer.from(
    process.env.QBO_CLIENT_ID + ":" + process.env.QBO_CLIENT_SECRET
  ).toString("base64");

  const response = await axios.post(
    process.env.QBO_TOKEN_URL,
    qs.stringify({
      grant_type: "refresh_token",
      refresh_token: refreshToken
    }),
    {
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/x-www-form-urlencoded"
      }
    }
  );

  const tokens = response.data;

  // Save refreshed tokens to database
  await pool.execute(
    `
    UPDATE qbo_connections
    SET access_token = ?, refresh_token = ?, updated_at = NOW()
    WHERE realm_id = ?
    `,
    [
      tokens.access_token,
      tokens.refresh_token,
      realmId
    ]
  );

  return tokens.access_token;
}

module.exports = {
  refreshAccessToken
};