// services/excel/excelGraphService.js

const axios = require("axios");
const pool = require("../../config/db");

async function getStoredExcelConnection(userEmail) {
  const [rows] = await pool.execute(
    `
    SELECT user_email, access_token, refresh_token, expires_in, scope, updated_at
    FROM excel_connections
    WHERE user_email = ?
    LIMIT 1
    `,
    [userEmail]
  );

  return rows[0] || null;
}

async function saveExcelTokens(userEmail, tokenData) {
  await pool.execute(
    `
    INSERT INTO excel_connections
    (
      user_email,
      access_token,
      refresh_token,
      expires_in,
      scope,
      updated_at
    )
    VALUES (?, ?, ?, ?, ?, NOW())
    ON DUPLICATE KEY UPDATE
      access_token = VALUES(access_token),
      refresh_token = VALUES(refresh_token),
      expires_in = VALUES(expires_in),
      scope = VALUES(scope),
      updated_at = NOW()
    `,
    [
      userEmail,
      tokenData.access_token,
      tokenData.refresh_token || null,
      tokenData.expires_in || null,
      tokenData.scope || null
    ]
  );
}

async function refreshGraphToken(userEmail, refreshToken) {
  const response = await axios.post(
    `https://login.microsoftonline.com/${process.env.GRAPH_TENANT_ID}/oauth2/v2.0/token`,
    new URLSearchParams({
      client_id: process.env.GRAPH_CLIENT_ID,
      client_secret: process.env.GRAPH_CLIENT_SECRET,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
      scope: "offline_access User.Read Files.ReadWrite"
    }),
    {
      headers: {
        "Content-Type": "application/x-www-form-urlencoded"
      }
    }
  );

  const tokenData = response.data;

  await saveExcelTokens(userEmail, tokenData);

  return tokenData.access_token;
}

async function getGraphToken(userEmail) {
  const conn = await getStoredExcelConnection(userEmail);

  if (!conn) {
    const err = new Error("Excel connection not found");
    err.code = "EXCEL_CONNECTION_NOT_FOUND";
    throw err;
  }

  if (!conn.refresh_token) {
    const err = new Error("Missing refresh token");
    err.code = "EXCEL_REFRESH_TOKEN_MISSING";
    throw err;
  }

  try {
    return await refreshGraphToken(userEmail, conn.refresh_token);
  } catch (error) {
    const err = new Error("Failed to refresh token");
    err.code = "EXCEL_TOKEN_REFRESH_FAILED";
    err.original = error.response?.data || error.message;
    throw err;
  }
}

module.exports = {
  getGraphToken,
  getStoredExcelConnection,
  saveExcelTokens
};