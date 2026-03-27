// services/sync/datasetProcessors/accountsProcessor.js

const { queryQuickBooks } = require("../../qbo/qboApiService");
const { generateHash } = require("../../../utils/hash");
const { ensureTable, getTableRows, addRows } = require("../../excel/graphService");

async function syncAccounts({ realmId }) {

  console.log("🏦 Syncing Accounts...");

  const columns = [
    "ID",
    "Name",
    "Type",
    "Subtype",
    "Balance",
    "Hash"
  ];

  await ensureTable(realmId, "Accounts", columns);

  const data = await queryQuickBooks(
    realmId,
    "SELECT * FROM Account MAXRESULTS 1000"
  );

  const accounts = data.Account || [];

  if (!accounts.length) {
    console.log("⚠️ No accounts found");
    return;
  }

  let existingHashes = new Set();

  try {
    const existing = await getTableRows(realmId, "Accounts");

    existing?.value?.forEach(r => {
      const hash = r.values?.[0]?.[5];
      if (hash) existingHashes.add(hash);
    });
  } catch {}

  const newRows = [];

  for (const acc of accounts) {

    const hash = generateHash([
      acc.Name,
      acc.AccountType,
      acc.AccountSubType,
      acc.CurrentBalance
    ]);

    if (existingHashes.has(hash)) continue;

    newRows.push([
      acc.Id,
      acc.Name,
      acc.AccountType,
      acc.AccountSubType,
      acc.CurrentBalance || 0,
      hash
    ]);
  }

  if (!newRows.length) {
    console.log("⚠️ No new accounts to sync");
    return;
  }

  await addRows(realmId, "Accounts", newRows);

  console.log(`✅ Synced ${newRows.length} accounts`);
}

module.exports = { syncAccounts };