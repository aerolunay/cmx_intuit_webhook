const axios = require("axios");
const pool = require("../../config/db");
const { refreshAccessToken } = require("../../utils/tokenService");

/*
---------------------------------------------------------
GET VALID ACCESS TOKEN
---------------------------------------------------------
*/
async function getValidAccessToken(realmId) {

  const [rows] = await pool.execute(
    "SELECT * FROM qbo_connections WHERE realm_id = ? LIMIT 1",
    [realmId]
  );

  if (!rows.length) {
    throw new Error("QuickBooks connection not found");
  }

  const conn = rows[0];

  const lastUpdated = new Date(conn.updated_at);
  const now = new Date();

  const minutesSinceRefresh = (now - lastUpdated) / 1000 / 60;

  if (minutesSinceRefresh > 55) {

    console.log("🔄 Refreshing QuickBooks access token...");

    const newAccessToken = await refreshAccessToken(
      realmId,
      conn.refresh_token
    );

    return newAccessToken;
  }

  return conn.access_token;
}

/*
---------------------------------------------------------
GENERIC REQUEST WRAPPER (🔥 FINAL HARDENED)
---------------------------------------------------------
*/
async function qboRequest(
  { realmId, method = "GET", url, params, data },
  retry = true
) {

  let accessToken = await getValidAccessToken(realmId);

  try {

    const res = await axios({
      method,
      url,
      params,
      data,
      timeout: 15000,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
        "Content-Type": "application/json"
      }
    });

    return res.data;

  } catch (err) {

    const qbError = err.response?.data;
    const status = err.response?.status;

    const errorMessage =
      qbError?.Fault?.Error?.[0]?.Message ||
      qbError?.Fault?.Error?.[0]?.Detail ||
      err.message;

    // 🔥 TOKEN EXPIRED
    if (status === 401 && retry) {

      console.log("🔄 Token expired → refreshing...");

      const [rows] = await pool.execute(
        "SELECT refresh_token FROM qbo_connections WHERE realm_id = ? LIMIT 1",
        [realmId]
      );

      const newToken = await refreshAccessToken(
        realmId,
        rows[0].refresh_token
      );

      try {
        const retryRes = await axios({
          method,
          url,
          params,
          data,
          timeout: 15000,
          headers: {
            Authorization: `Bearer ${newToken}`,
            Accept: "application/json",
            "Content-Type": "application/json"
          }
        });

        return retryRes.data;

      } catch (retryErr) {
        console.error("❌ Retry failed after token refresh");
        throw retryErr;
      }
    }

    // 🔥 RATE LIMIT
    if (status === 429 && retry) {

      console.log("⏳ Rate limited → retrying...");

      await new Promise(res => setTimeout(res, 1000));

      return qboRequest(
        { realmId, method, url, params, data },
        false
      );
    }

    console.error("❌ QBO API Error:", JSON.stringify(qbError, null, 2));

    const error = new Error(errorMessage);
    error.code = "QBO_REQUEST_FAILED";
    throw error;
  }
}

/*
---------------------------------------------------------
GENERIC QUERY
---------------------------------------------------------
*/
async function queryQuickBooks(realmId, query) {

  const data = await qboRequest({
    realmId,
    url: `${process.env.QBO_API_BASE}/v3/company/${realmId}/query`,
    params: {
      query,
      minorversion: 75
    }
  });

  return data?.QueryResponse || {};
}

/*
---------------------------------------------------------
GENERIC GET ENTITY BY ID
---------------------------------------------------------
*/
async function getEntityById(realmId, entity, id) {

  try {

    const entityLower = entity.toLowerCase();

    const data = await qboRequest({
      realmId,
      url: `${process.env.QBO_API_BASE}/v3/company/${realmId}/${entityLower}/${id}?minorversion=75`
    });

    if (data?.[entity]) {
      return data[entity];
    }

    if (data?.QueryResponse?.[entity]?.length) {
      return data.QueryResponse[entity][0];
    }

    const err = new Error(`${entity} not found (ID: ${id})`);
    err.code = "QBO_ENTITY_NOT_FOUND";
    throw err;

  } catch (err) {

    console.error(`❌ GET ${entity} ERROR:`, err.message);
    throw err;
  }
}

/*
---------------------------------------------------------
CUSTOMERS
---------------------------------------------------------
*/
async function getCustomers(realmId) {

  const data = await queryQuickBooks(
    realmId,
    "SELECT Id, DisplayName, CompanyName, PrimaryEmailAddr, PrimaryPhone, Balance, SyncToken FROM Customer"
  );

  return data.Customer || [];
}

/*
---------------------------------------------------------
INVOICES
---------------------------------------------------------
*/
async function getInvoices(realmId) {

  const data = await queryQuickBooks(
    realmId,
    "SELECT Id, DocNumber, CustomerRef, TxnDate, TotalAmt, Balance, SyncToken FROM Invoice"
  );

  return data.Invoice || [];
}

/*
---------------------------------------------------------
BILLS
---------------------------------------------------------
*/
async function getBills(realmId) {

  const data = await queryQuickBooks(
    realmId,
    "SELECT Id, VendorRef, TxnDate, DueDate, TotalAmt, Balance, SyncToken FROM Bill"
  );

  return data.Bill || [];
}

/*
---------------------------------------------------------
ACCOUNTS
---------------------------------------------------------
*/
async function getAccounts(realmId) {

  const data = await queryQuickBooks(
    realmId,
    "SELECT Id, Name, AccountType, AccountSubType, Classification, Active, SyncToken FROM Account"
  );

  return data.Account || [];
}

/*
---------------------------------------------------------
EXPORTS
---------------------------------------------------------
*/
module.exports = {
  getValidAccessToken,
  queryQuickBooks,
  getEntityById,

  getCustomers,
  getInvoices,
  getBills,
  getAccounts
};