const axios = require("axios");
const qs = require("qs");
const pool = require("../core/db");
const guard = require("../connections/connectionGuardService");

/*
========================================
BUILD AUTH URL
========================================
*/
function getQboAuthUrl({ state }) {
  const query = qs.stringify({
    client_id: process.env.QBO_CLIENT_ID,
    response_type: "code",
    scope: process.env.QBO_SCOPE,
    redirect_uri: process.env.QBO_REDIRECT_URI,
    state
  });

  return `${process.env.QBO_AUTH_BASE}?${query}`;
}

/*
========================================
EXCHANGE CODE → TOKEN
========================================
*/
async function exchangeQboCode(code) {
  const response = await axios.post(
    process.env.QBO_TOKEN_URL,
    qs.stringify({
      grant_type: "authorization_code",
      code,
      redirect_uri: process.env.QBO_REDIRECT_URI
    }),
    {
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization:
          "Basic " +
          Buffer.from(
            `${process.env.QBO_CLIENT_ID}:${process.env.QBO_CLIENT_SECRET}`
          ).toString("base64")
      }
    }
  );

  return response.data;
}

/*
========================================
SAVE QBO CONNECTION
========================================
*/
async function saveQboConnection({ realmId, tokenData, userId }) {

  // ✅ FIX: move guard here
  await guard.ensureSingleActiveConnection(userId);

  await pool.execute(
    `
    INSERT INTO qbo_connections
    (
      realm_id,
      user_id,
      access_token,
      refresh_token,
      token_type,
      expires_in,
      refresh_token_expires_in,
      scope,
      created_at,
      updated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
    ON DUPLICATE KEY UPDATE
      access_token = VALUES(access_token),
      refresh_token = VALUES(refresh_token),
      updated_at = NOW()
    `,
    [
      realmId,
      userId,
      tokenData.access_token || null,
      tokenData.refresh_token || null,
      tokenData.token_type || null,
      tokenData.expires_in || null,
      tokenData.refresh_token_expires_in || null,
      tokenData.scope || null
    ]
  );
}

/*
========================================
MAIN CALLBACK HANDLER
========================================
*/
async function handleQboCallback({ code, realmId, userId }) {

  if (!realmId) {
    throw new Error("Missing realmId from QuickBooks callback");
  }

  if (!userId) {
    throw new Error("Missing userId (auth required)");
  }

  const tokenData = await exchangeQboCode(code);

  await saveQboConnection({
    realmId,
    tokenData,
    userId
  });

  return {
    realmId
  };
}

module.exports = {
  getQboAuthUrl,
  handleQboCallback
};