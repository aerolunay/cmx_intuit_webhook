const axios = require("axios");
const { getValidAccessToken, getEntityById } = require("./qboApiService");

/*
--------------------------------------------------
GENERIC POST TO QBO
--------------------------------------------------
*/
async function postToQBO(realmId, entity, payload) {

  const token = await getValidAccessToken(realmId);

  const res = await axios.post(
    `${process.env.QBO_API_BASE}/v3/company/${realmId}/${entity}`,
    payload,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json"
      }
    }
  );

  return res.data;
}

/*
==================================================
CUSTOMERS
==================================================
*/
async function createCustomer(realmId, payload) {
  return await postToQBO(realmId, "customer", payload);
}

async function updateCustomer(realmId, id, payload) {

  const existing = await getEntityById(realmId, "Customer", id);

  return await postToQBO(realmId, "customer", {
    Id: id,
    SyncToken: existing.SyncToken,
    sparse: true,
    ...payload
  });
}

/*
==================================================
ACCOUNTS
==================================================
*/
async function createAccount(realmId, payload) {
  return await postToQBO(realmId, "account", payload);
}

async function updateAccount(realmId, id, payload) {

  const existing = await getEntityById(realmId, "Account", id);

  return await postToQBO(realmId, "account", {
    Id: id,
    SyncToken: existing.SyncToken,
    sparse: true,
    ...payload
  });
}

/*
==================================================
INVOICES
==================================================
*/
async function createInvoice(realmId, payload) {
  return await postToQBO(realmId, "invoice", payload);
}

async function updateInvoice(realmId, id, payload) {

  const existing = await getEntityById(realmId, "Invoice", id);

  return await postToQBO(realmId, "invoice", {
    Id: id,
    SyncToken: existing.SyncToken,
    sparse: true,
    ...payload
  });
}

/*
==================================================
BILLS
==================================================
*/
async function createBill(realmId, payload) {
  return await postToQBO(realmId, "bill", payload);
}

async function updateBill(realmId, id, payload) {

  const existing = await getEntityById(realmId, "Bill", id);

  return await postToQBO(realmId, "bill", {
    Id: id,
    SyncToken: existing.SyncToken,
    sparse: true,
    ...payload
  });
}

/*
--------------------------------------------------
EXPORTS
--------------------------------------------------
*/
module.exports = {
  createCustomer,
  updateCustomer,

  createAccount,
  updateAccount,

  createInvoice,
  updateInvoice,

  createBill,
  updateBill
};