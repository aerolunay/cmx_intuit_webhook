//services/excel/excelGraphService.js

const axios = require("axios");
const pool = require("../../config/db");

async function getGraphToken(userEmail) {

  const [rows] = await pool.execute(
    `SELECT refresh_token 
     FROM excel_connections
     WHERE user_email = ?`,
    [userEmail]
  );

  if (!rows.length) {
    throw new Error("Excel connection not found for user");
  }

  const refreshToken = rows[0].refresh_token;

  const response = await axios.post(
    `https://login.microsoftonline.com/${process.env.GRAPH_TENANT_ID}/oauth2/v2.0/token`,
    new URLSearchParams({
      client_id: process.env.GRAPH_CLIENT_ID,
      client_secret: process.env.GRAPH_CLIENT_SECRET,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
      scope: "https://graph.microsoft.com/.default offline_access"
    }),
    {
      headers: {
        "Content-Type": "application/x-www-form-urlencoded"
      }
    }
  );

  return response.data.access_token;

}

module.exports = { getGraphToken };