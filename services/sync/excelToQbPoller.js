const pool = require("../../config/db");

const {
  syncCustomersToExcel,
  syncAccountsToExcel,
  syncInvoicesToExcel,
  syncBillsToExcel
} = require("./qbToExcelService");

const { getGraphToken } = require("../excel/excelGraphService");
const {
  getRows,
  createSession,
  updateRowByIndex
} = require("../excel/excelBulkWriter");

const {
  createCustomer,
  updateCustomer,
  createAccount,
  createInvoice,
  createBill
} = require("../qbo/qboWriteService");

// 🔥 HYBRID SYNC GLOBAL TIMER
let lastFullSync = 0;
const FULL_SYNC_INTERVAL = 5 * 60 * 1000; // 5 minutes

function normalize(v) {
  return String(v || "").trim().toUpperCase();
}

function now() {
  return new Date().toISOString();
}

/*
==================================================
CUSTOMERS
==================================================
*/
async function processCustomers(ctx) {

  const { realmId, excelUser, fileId, graphToken, sessionId } = ctx;

  const rows = await getRows(graphToken, excelUser, fileId, "Customers", sessionId);

  // 🔥 AUTO RECOVERY
  if (!rows.length) {
    console.log("⚠️ Customers empty → forcing QB → Excel sync...");
    await syncCustomersToExcel(realmId, excelUser, fileId);
    return { created: 0, updated: 0, forced: true };
  }

  let created = 0, updated = 0;

  for (const row of rows) {

    const i = row.index;
    const v = row.values?.[0] || [];

    const [
      id,
      name,
      companyName,
      email,
      phone,
      balance,
      sync_status,
      source
    ] = v;

    const status = normalize(sync_status);
    const src = normalize(source);

    if (src !== "EXCEL" || !["NEW", "UPDATE"].includes(status)) continue;

    console.log(`➡ Customer row ${i} (${status})`);

    await updateRowByIndex(graphToken, excelUser, fileId, "Customers", i, [
      id, name, companyName, email, phone, balance,
      "PROCESSING", "EXCEL", now()
    ], sessionId);

    let newId = id;

    if (status === "NEW") {
      const r = await createCustomer(realmId, {
        DisplayName: name,
        CompanyName: companyName,
        PrimaryEmailAddr: email ? { Address: email } : undefined,
        PrimaryPhone: phone ? { FreeFormNumber: phone } : undefined,
      });

      newId = r?.Customer?.Id;
      created++;
    }

    if (status === "UPDATE" && id) {
      await updateCustomer(realmId, id, {
        DisplayName: name,
        CompanyName: companyName,
        PrimaryEmailAddr: email ? { Address: email } : undefined,
        PrimaryPhone: phone ? { FreeFormNumber: phone } : undefined,
      });

      updated++;
    }

    await updateRowByIndex(graphToken, excelUser, fileId, "Customers", i, [
      newId,
      name,
      companyName,
      email,
      phone,
      balance,
      "SYNCED",
      "QB",
      now()
    ], sessionId);
  }

  return { created, updated, forced: false };
}

/*
==================================================
ACCOUNTS / INVOICES / BILLS (UNCHANGED LOGIC)
==================================================
*/
async function processAccounts(ctx) {
  const rows = await getRows(ctx.graphToken, ctx.excelUser, ctx.fileId, "Accounts", ctx.sessionId);
  let created = 0;

  for (const row of rows) {
    const i = row.index;
    const v = row.values?.[0] || [];

    const [id, name, type, , , , sync_status, source] = v;

    if (normalize(source) !== "EXCEL" || normalize(sync_status) !== "NEW") continue;

    await updateRowByIndex(ctx.graphToken, ctx.excelUser, ctx.fileId, "Accounts", i, [
      id, name, type, "", "", "",
      "PROCESSING", "EXCEL", now()
    ], ctx.sessionId);

    const r = await createAccount(ctx.realmId, {
      Name: name,
      AccountType: type || "Expense"
    });

    created++;

    await updateRowByIndex(ctx.graphToken, ctx.excelUser, ctx.fileId, "Accounts", i, [
      r?.Account?.Id, name, type, "", "", "",
      "SYNCED", "QB", now()
    ], ctx.sessionId);
  }

  return { created };
}

async function processInvoices(ctx) {
  const rows = await getRows(ctx.graphToken, ctx.excelUser, ctx.fileId, "Invoices", ctx.sessionId);
  let created = 0;

  for (const row of rows) {
    const i = row.index;
    const v = row.values?.[0] || [];

    const [id, docNumber, customer, date, total, , , sync_status, source] = v;

    if (normalize(source) !== "EXCEL" || normalize(sync_status) !== "NEW") continue;

    await updateRowByIndex(ctx.graphToken, ctx.excelUser, ctx.fileId, "Invoices", i, [
      id, docNumber, customer, date, total, "", "",
      "PROCESSING", "EXCEL", now()
    ], ctx.sessionId);

    const r = await createInvoice(ctx.realmId, {
      DocNumber: docNumber,
      TxnDate: date,
      CustomerRef: { name: customer },
      Line: [{
        Amount: Number(total || 0),
        DetailType: "SalesItemLineDetail",
        SalesItemLineDetail: { ItemRef: { value: "1" } }
      }]
    });

    created++;

    await updateRowByIndex(ctx.graphToken, ctx.excelUser, ctx.fileId, "Invoices", i, [
      r?.Invoice?.Id, docNumber, customer, date, total, "", "",
      "SYNCED", "QB", now()
    ], ctx.sessionId);
  }

  return { created };
}

async function processBills(ctx) {
  const rows = await getRows(ctx.graphToken, ctx.excelUser, ctx.fileId, "Bills", ctx.sessionId);
  let created = 0;

  for (const row of rows) {
    const i = row.index;
    const v = row.values?.[0] || [];

    const [id, vendor, date, dueDate, total, , sync_status, source] = v;

    if (normalize(source) !== "EXCEL" || normalize(sync_status) !== "NEW") continue;

    await updateRowByIndex(ctx.graphToken, ctx.excelUser, ctx.fileId, "Bills", i, [
      id, vendor, date, dueDate, total, "",
      "PROCESSING", "EXCEL", now()
    ], ctx.sessionId);

    const r = await createBill(ctx.realmId, {
      TxnDate: date,
      DueDate: dueDate,
      VendorRef: { name: vendor }
    });

    created++;

    await updateRowByIndex(ctx.graphToken, ctx.excelUser, ctx.fileId, "Bills", i, [
      r?.Bill?.Id, vendor, date, dueDate, total, "",
      "SYNCED", "QB", now()
    ], ctx.sessionId);
  }

  return { created };
}

/*
==================================================
MAIN (🔥 HYBRID LOGIC APPLIED HERE)
==================================================
*/
async function runExcelToQbSync() {

  try {

    console.log("🔄 Running FULL Excel ↔ QB sync...");

    const [connections] = await pool.execute(
      "SELECT * FROM qb_excel_connections"
    );

    for (const conn of connections) {

      const ctx = {
        excelUser: conn.excel_user,
        fileId: conn.file_id,
        realmId: conn.realm_id
      };

      console.log(`\n👤 Syncing: ${ctx.excelUser}`);

      try {

        ctx.graphToken = await getGraphToken(ctx.excelUser);
        ctx.sessionId = await createSession(ctx.graphToken, ctx.excelUser, ctx.fileId);

        const c = await processCustomers(ctx);

        if (c.forced) continue;

        const a = await processAccounts(ctx);
        const i = await processInvoices(ctx);
        const b = await processBills(ctx);

        const nowTime = Date.now();

        const hasChanges =
          c.created || c.updated || a.created || i.created || b.created;

        const shouldPeriodicSync =
          nowTime - lastFullSync > FULL_SYNC_INTERVAL;

        if (hasChanges) {

          console.log("🔄 Changes detected → refreshing QB → Excel...");

          await syncCustomersToExcel(ctx.realmId, ctx.excelUser, ctx.fileId);
          await syncAccountsToExcel(ctx.realmId, ctx.excelUser, ctx.fileId);
          await syncInvoicesToExcel(ctx.realmId, ctx.excelUser, ctx.fileId);
          await syncBillsToExcel(ctx.realmId, ctx.excelUser, ctx.fileId);

          lastFullSync = nowTime;

        } else if (shouldPeriodicSync) {

          console.log("⏱ Periodic sync → refreshing QB → Excel...");

          await syncCustomersToExcel(ctx.realmId, ctx.excelUser, ctx.fileId);
          await syncAccountsToExcel(ctx.realmId, ctx.excelUser, ctx.fileId);
          await syncInvoicesToExcel(ctx.realmId, ctx.excelUser, ctx.fileId);
          await syncBillsToExcel(ctx.realmId, ctx.excelUser, ctx.fileId);

          lastFullSync = nowTime;

        } else {

          console.log("⏭ No changes → skipping QB refresh");

        }

      } catch (err) {

        if (
          err.code === "EXCEL_CONNECTION_NOT_FOUND" ||
          err.code === "EXCEL_REFRESH_TOKEN_MISSING" ||
          err.code === "EXCEL_TOKEN_REFRESH_FAILED"
        ) {
          console.log(`⚠️ Excel auth required for ${ctx.excelUser}`);
          continue; // skip user, do NOT crash poller
        }

        console.error("❌ Client error:", err.response?.data || err.message);
      }

    }

  } catch (err) {
    console.error("❌ Poller error:", err.message);
  }

}

module.exports = { runExcelToQbSync };