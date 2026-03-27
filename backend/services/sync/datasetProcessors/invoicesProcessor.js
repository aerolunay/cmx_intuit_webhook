// services/sync/datasetProcessors/invoicesProcessor.js

const { queryQuickBooks } = require("../../qbo/qboApiService");
const { generateHash } = require("../../../utils/hash");
const { ensureTable, getTableRows, addRows } = require("../../excel/graphService");

/*
========================================
SYNC INVOICES
========================================
*/
async function syncInvoices({ realmId }) {

  console.log("🧾 Syncing Invoices...");

  const columns = [
    "ID",
    "Customer",
    "Amount",
    "Date",
    "Status",
    "Hash"
  ];

  await ensureTable(realmId, "Invoices", columns);

  const data = await queryQuickBooks(
    realmId,
    "SELECT * FROM Invoice MAXRESULTS 1000"
  );

  const invoices = data.Invoice || [];

  if (!invoices.length) {
    console.log("⚠️ No invoices found");
    return;
  }

  /*
  ========================================
  EXISTING HASHES
  ========================================
  */
  let existingHashes = new Set();

  try {
    const existing = await getTableRows(realmId, "Invoices");

    existing?.value?.forEach(r => {
      const hash = r.values?.[0]?.[5];
      if (hash) existingHashes.add(hash);
    });

  } catch {
    console.warn("⚠️ No existing invoice rows");
  }

  /*
  ========================================
  BUILD ROWS
  ========================================
  */
  const newRows = [];

  for (const inv of invoices) {

    const customer = inv.CustomerRef?.name || "";
    const amount = inv.TotalAmt || 0;
    const date = inv.TxnDate || "";
    const status = inv.Balance > 0 ? "Open" : "Paid";

    const hash = generateHash([
      inv.Id,
      customer,
      amount,
      date,
      status
    ]);

    if (existingHashes.has(hash)) continue;

    newRows.push([
      inv.Id,
      customer,
      amount,
      date,
      status,
      hash
    ]);
  }

  if (!newRows.length) {
    console.log("⚠️ No new invoices to sync");
    return;
  }

  await addRows(realmId, "Invoices", newRows);

  console.log(`✅ Synced ${newRows.length} invoices`);
}

module.exports = { syncInvoices };