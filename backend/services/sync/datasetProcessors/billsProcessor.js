// services/sync/datasetProcessors/billsProcessor.js

const { queryQuickBooks } = require("../../qbo/qboApiService");
const { generateHash } = require("../../../utils/hash");
const { ensureTable, getTableRows, addRows } = require("../../excel/graphService");

async function syncBills({ realmId }) {

  console.log("💵 Syncing Bills...");

  const columns = [
    "ID",
    "Vendor",
    "Amount",
    "Date",
    "Status",
    "Hash"
  ];

  await ensureTable(realmId, "Bills", columns);

  const data = await queryQuickBooks(
    realmId,
    "SELECT * FROM Bill MAXRESULTS 1000"
  );

  const bills = data.Bill || [];

  if (!bills.length) {
    console.log("⚠️ No bills found");
    return;
  }

  let existingHashes = new Set();

  try {
    const existing = await getTableRows(realmId, "Bills");

    existing?.value?.forEach(r => {
      const hash = r.values?.[0]?.[5];
      if (hash) existingHashes.add(hash);
    });

  } catch {
    console.warn("⚠️ No existing bill rows");
  }

  const newRows = [];

  for (const bill of bills) {

    const vendor = bill.VendorRef?.name || "";
    const amount = bill.TotalAmt || 0;
    const date = bill.TxnDate || "";
    const status = bill.Balance > 0 ? "Open" : "Paid";

    const hash = generateHash([
      bill.Id,
      vendor,
      amount,
      date,
      status
    ]);

    if (existingHashes.has(hash)) continue;

    newRows.push([
      bill.Id,
      vendor,
      amount,
      date,
      status,
      hash
    ]);
  }

  if (!newRows.length) {
    console.log("⚠️ No new bills to sync");
    return;
  }

  await addRows(realmId, "Bills", newRows);

  console.log(`✅ Synced ${newRows.length} bills`);
}

module.exports = { syncBills };