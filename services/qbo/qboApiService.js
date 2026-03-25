// services/qbo/qboApiService.js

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
GENERIC REQUEST WRAPPER (handles QB errors)
---------------------------------------------------------
*/
async function qboRequest({ realmId, method = "GET", url, params, data }) {

  const accessToken = await getValidAccessToken(realmId);

  try {

    const res = await axios({
      method,
      url,
      params,
      data,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
        "Content-Type": "application/json"
      }
    });

    return res.data;

  } catch (err) {

    const qbError = err.response?.data;

    console.error("❌ QBO API Error:", JSON.stringify(qbError, null, 2));

    throw new Error(
      qbError?.Fault?.Error?.[0]?.Message ||
      qbError?.Fault?.Error?.[0]?.Detail ||
      err.message
    );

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
GENERIC GET ENTITY BY ID (🔥 REQUIRED FOR SyncToken)
---------------------------------------------------------
*/
/*
---------------------------------------------------------
GENERIC GET ENTITY BY ID (🔥 FIXED)
---------------------------------------------------------
*/
async function getEntityById(realmId, entity, id) {

  const entityLower = entity.toLowerCase();

  const data = await qboRequest({
    realmId,
    url: `${process.env.QBO_API_BASE}/v3/company/${realmId}/${entityLower}/${id}?minorversion=75`
  });

  return data?.[entity];
}

/*
---------------------------------------------------------
CUSTOMERS
---------------------------------------------------------
*/
async function getCustomers(realmId) {

  const data = await queryQuickBooks(
    realmId,
    "SELECT Id, DisplayName, CompanyName, PrimaryEmailAddr, PrimaryPhone, Balance FROM Customer"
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
  getEntityById, // 🔥 critical for updates

  getCustomers,
  getInvoices,
  getBills,
  getAccounts
};