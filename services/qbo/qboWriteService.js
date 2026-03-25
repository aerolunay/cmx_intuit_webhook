const axios = require("axios");
const { getValidAccessToken, getEntityById } = require("./qboApiService");

/*
==================================================
GENERIC POST TO QBO (🔥 HARDENED)
==================================================
*/
async function postToQBO(realmId, entity, payload, retry = true) {

  try {

    const token = await getValidAccessToken(realmId);

    const res = await axios.post(
      `${process.env.QBO_API_BASE}/v3/company/${realmId}/${entity}`,
      payload,
      {
        timeout: 15000,
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json"
        }
      }
    );

    return res.data;

  } catch (err) {

    const qbError = err.response?.data;
    const status = err.response?.status;

    const message =
      qbError?.Fault?.Error?.[0]?.Message ||
      qbError?.Fault?.Error?.[0]?.Detail ||
      err.message;

    // 🔥 RETRY TOKEN EXPIRED
    if (status === 401 && retry) {
      console.log(`🔄 ${entity} retry (token expired)`);
      return postToQBO(realmId, entity, payload, false);
    }

    // 🔥 RETRY RATE LIMIT
    if (status === 429 && retry) {
      console.log(`⏳ ${entity} rate limited, retrying...`);
      await new Promise(r => setTimeout(r, 1000));
      return postToQBO(realmId, entity, payload, false);
    }

    console.error(`❌ QBO ${entity.toUpperCase()} ERROR:`, message);

    const error = new Error(message);
    error.code = "QBO_REQUEST_FAILED";
    throw error;
  }
}

/*
==================================================
GENERIC UPDATE HANDLER (🔥 HARDENED)
==================================================
*/
async function updateEntity(realmId, entityName, endpoint, id, payload) {

  try {

    const existing = await getEntityById(realmId, entityName, id);

    if (!existing || !existing.SyncToken) {
      throw new Error(`${entityName} not found or missing SyncToken`);
    }

    return await postToQBO(realmId, endpoint, {
      Id: id,
      SyncToken: existing.SyncToken,
      sparse: true,
      ...payload
    });

  } catch (err) {

    const message = err.message || "";

    // 🔥 HANDLE STALE SYNCTOKEN (very important)
    if (message.includes("Stale Object Error")) {

      console.log(`🔄 ${entityName} stale SyncToken → retrying...`);

      const latest = await getEntityById(realmId, entityName, id);

      return await postToQBO(realmId, endpoint, {
        Id: id,
        SyncToken: latest.SyncToken,
        sparse: true,
        ...payload
      });
    }

    console.error(`❌ QBO UPDATE ${entityName.toUpperCase()} ERROR:`, message);
    throw err;
  }
}

/*
==================================================
CUSTOMERS
==================================================
*/
async function createCustomer(realmId, payload) {
  return postToQBO(realmId, "customer", payload);
}

async function updateCustomer(realmId, id, payload) {
  return updateEntity(realmId, "Customer", "customer", id, payload);
}

/*
==================================================
ACCOUNTS
==================================================
*/
async function createAccount(realmId, payload) {
  return postToQBO(realmId, "account", payload);
}

async function updateAccount(realmId, id, payload) {
  return updateEntity(realmId, "Account", "account", id, payload);
}

/*
==================================================
INVOICES
==================================================
*/
async function createInvoice(realmId, payload) {
  return postToQBO(realmId, "invoice", payload);
}

async function updateInvoice(realmId, id, payload) {
  return updateEntity(realmId, "Invoice", "invoice", id, payload);
}

/*
==================================================
BILLS
==================================================
*/
async function createBill(realmId, payload) {
  return postToQBO(realmId, "bill", payload);
}

async function updateBill(realmId, id, payload) {
  return updateEntity(realmId, "Bill", "bill", id, payload);
}

/*
==================================================
OPTIONAL: DEACTIVATE
==================================================
*/
async function deactivateEntity(realmId, entityName, endpoint, id) {

  const existing = await getEntityById(realmId, entityName, id);

  return await postToQBO(realmId, endpoint, {
    Id: id,
    SyncToken: existing.SyncToken,
    Active: false,
    sparse: true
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
  updateBill,

  deactivateEntity
};