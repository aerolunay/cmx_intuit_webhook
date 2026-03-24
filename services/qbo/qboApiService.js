// services/qbo/qboApiService.js

const axios = require("axios");
const pool = require("../../config/db");
const { refreshAccessToken } = require("../../utils/tokenService");

/*
---------------------------------------------------------
GET VALID ACCESS TOKEN
Handles automatic refresh if expired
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
---------------------------------------------------------
GENERIC QBO QUERY FUNCTION
---------------------------------------------------------
*/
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

/*
---------------------------------------------------------
CUSTOMERS
---------------------------------------------------------
*/
async function getCustomers(realmId) {

  const data = await queryQuickBooks(
    realmId,
    "SELECT Id, DisplayName, PrimaryEmailAddr, PrimaryPhone, Balance FROM Customer"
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
    "SELECT Id, DocNumber, CustomerRef, TxnDate, TotalAmt, Balance FROM Invoice"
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
    "SELECT Id, VendorRef, TxnDate, DueDate, TotalAmt, Balance FROM Bill"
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
    "SELECT Id, Name, AccountType, AccountSubType, Classification, Active FROM Account"
  );

  return data.Account || [];
}

/*
---------------------------------------------------------
GET SINGLE INVOICE
---------------------------------------------------------
*/
async function getInvoiceById(realmId, invoiceId) {

  const accessToken = await getValidAccessToken(realmId);

  const response = await axios.get(
    `${process.env.QBO_API_BASE}/v3/company/${realmId}/invoice/${invoiceId}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json"
      }
    }
  );

  return response.data.Invoice;
}

/*
---------------------------------------------------------
EXPORTS
---------------------------------------------------------
*/
module.exports = {
  queryQuickBooks,
  getCustomers,
  getInvoices,
  getBills,
  getAccounts,
  getInvoiceById
};