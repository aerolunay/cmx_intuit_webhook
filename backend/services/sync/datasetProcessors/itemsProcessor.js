// services/sync/datasetProcessors/itemsProcessor.js

const { queryQuickBooks } = require("../../qbo/qboApiService");
const { generateHash } = require("../../../utils/hash");
const { ensureTable, getTableRows, addRows } = require("../../excel/graphService");

async function syncItems({ realmId }) {

  console.log("📦 Syncing Items...");

  const columns = [
    "ID",
    "Name",
    "Type",
    "IncomeAccount",
    "ExpenseAccount",
    "Hash"
  ];

  await ensureTable(realmId, "Items", columns);

  const data = await queryQuickBooks(
    realmId,
    "SELECT * FROM Item MAXRESULTS 1000"
  );

  const items = data.Item || [];

  if (!items.length) {
    console.log("⚠️ No items found");
    return;
  }

  let existingHashes = new Set();

  try {
    const existing = await getTableRows(realmId, "Items");

    existing?.value?.forEach(r => {
      const hash = r.values?.[0]?.[5];
      if (hash) existingHashes.add(hash);
    });
  } catch {}

  const newRows = [];

  for (const item of items) {

    const hash = generateHash([
      item.Name,
      item.Type,
      item.IncomeAccountRef?.name,
      item.ExpenseAccountRef?.name
    ]);

    if (existingHashes.has(hash)) continue;

    newRows.push([
      item.Id,
      item.Name,
      item.Type,
      item.IncomeAccountRef?.name || "",
      item.ExpenseAccountRef?.name || "",
      hash
    ]);
  }

  if (!newRows.length) {
    console.log("⚠️ No new items to sync");
    return;
  }

  await addRows(realmId, "Items", newRows);

  console.log(`✅ Synced ${newRows.length} items`);
}

module.exports = { syncItems };