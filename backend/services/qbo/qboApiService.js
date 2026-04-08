const axios = require("axios");
const qs = require("qs");
const pool = require("../core/db");

const { retry } = require("../../utils/retry");

/*
========================================
GET QBO CONNECTION
========================================
*/
async function getQboConnection(realmId) {
  const [rows] = await pool.execute(
    `
    SELECT *
    FROM qbo_connections
    WHERE realm_id = ?
    LIMIT 1
    `,
    [realmId]
  );

  if (!rows.length) {
    throw new Error("No QBO connection found");
  }

  return rows[0];
}

/*
========================================
REFRESH ACCESS TOKEN
========================================
*/
async function refreshQboAccessToken(connection) {
  console.log("🔄 Refreshing QBO token...");

  const response = await retry(() =>
    axios.post(
      process.env.QBO_TOKEN_URL,
      qs.stringify({
        grant_type: "refresh_token",
        refresh_token: connection.refresh_token
      }),
      {
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Authorization:
            "Basic " +
            Buffer.from(
              `${process.env.QBO_CLIENT_ID}:${process.env.QBO_CLIENT_SECRET}`
            ).toString("base64")
        },
        timeout: 30000
      }
    ),
    { retries: 3, delay: 1000 }
  );

  const tokenData = response.data;

  await pool.execute(
    `
    UPDATE qbo_connections
    SET
      access_token = ?,
      refresh_token = ?,
      token_type = ?,
      expires_in = ?,
      refresh_token_expires_in = ?,
      scope = ?,
      updated_at = NOW()
    WHERE realm_id = ?
    `,
    [
      tokenData.access_token || null,
      tokenData.refresh_token || connection.refresh_token || null,
      tokenData.token_type || null,
      tokenData.expires_in || null,
      tokenData.refresh_token_expires_in || null,
      tokenData.scope || null,
      connection.realm_id
    ]
  );

  return tokenData.access_token;
}

/*
========================================
GET VALID ACCESS TOKEN
========================================
*/
async function getQboAccessToken(realmId) {
  const connection = await getQboConnection(realmId);

  const now = Date.now();
  const updatedAt = connection.updated_at
    ? new Date(connection.updated_at).getTime()
    : 0;

  const expiresInMs = (connection.expires_in || 3600) * 1000;

  const mustRefresh =
    !connection.access_token ||
    !updatedAt ||
    now - updatedAt > expiresInMs - 5 * 60 * 1000;

  if (mustRefresh) {
    return refreshQboAccessToken(connection);
  }

  return connection.access_token;
}

/*
========================================
RAW QBO REQUEST (WITH RETRY)
========================================
*/
async function qboRequest(realmId, method, path, data = null, params = null) {
  const token = await getQboAccessToken(realmId);

  try {
    const res = await retry(() =>
      axios({
        method,
        url: `${process.env.QBO_API_BASE}/v3/company/${realmId}${path}`,
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
          "Content-Type": "application/json"
        },
        data,
        params: {
          ...params,
          minorversion: 75
        },
        timeout: 30000
      }),
      {
        retries: 4,
        delay: 1000
      }
    );

    return res.data;

  } catch (err) {

    const status = err.response?.status;
    const dataResp = err.response?.data;

    console.error("❌ QBO ERROR");
    console.error("METHOD:", method);
    console.error("PATH:", path);
    console.error("STATUS:", status);
    console.error("DATA:", JSON.stringify(dataResp, null, 2));

    throw new Error(
      dataResp?.Fault?.Error?.[0]?.Message ||
      dataResp?.fault?.error?.[0]?.message ||
      dataResp?.error_description ||
      "QuickBooks request failed"
    );
  }
}

/*
========================================
QUERY QBO
========================================
*/
async function queryQuickBooks(realmId, query) {
  const data = await qboRequest(
    realmId,
    "GET",
    "/query",
    null,
    { query }
  );

  return data.QueryResponse || data.queryResponse || {};
}

/*
========================================
GET ENTITY BY ID
========================================
*/
async function getEntityById(realmId, entity, id) {
  const data = await qboRequest(
    realmId,
    "GET",
    `/${entity}/${id}`
  );

  return data[entity];
}

/*
========================================
CREATE ENTITY
NOTE: lowercase required
========================================
*/
async function createEntity(realmId, entity, payload) {
  const data = await qboRequest(
    realmId,
    "POST",
    `/${entity.toLowerCase()}`,
    payload
  );

  return data[entity];
}

/*
========================================
UPDATE ENTITY
NOTE: lowercase required
========================================
*/
async function updateEntity(realmId, entity, payload) {
  const data = await qboRequest(
    realmId,
    "POST",
    `/${entity.toLowerCase()}?operation=update`,
    payload
  );

  return data[entity];
}

module.exports = {
  getQboAccessToken,
  qboRequest,
  queryQuickBooks,
  getEntityById,
  createEntity,
  updateEntity
};