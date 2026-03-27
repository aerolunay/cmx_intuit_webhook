// services/sync/datasetProcessors/vendorsProcessor.js

const { queryQuickBooks } = require("../../qbo/qboApiService");
const { generateHash } = require("../../../utils/hash");
const { ensureTable, getTableRows, addRows } = require("../../excel/graphService");

async function syncVendors({ realmId }) {

  console.log("🏢 Syncing Vendors...");

  const columns = [
    "ID",
    "DisplayName",
    "CompanyName",
    "Email",
    "Phone",
    "Hash"
  ];

  await ensureTable(realmId, "Vendors", columns);

  const data = await queryQuickBooks(
    realmId,
    "SELECT * FROM Vendor MAXRESULTS 1000"
  );

  const vendors = data.Vendor || [];

  if (!vendors.length) {
    console.log("⚠️ No vendors found");
    return;
  }

  let existingHashes = new Set();

  try {
    const existing = await getTableRows(realmId, "Vendors");

    existing?.value?.forEach(r => {
      const hash = r.values?.[0]?.[5];
      if (hash) existingHashes.add(hash);
    });
  } catch {}

  const newRows = [];

  for (const v of vendors) {
    const email = v.PrimaryEmailAddr?.Address || "";
    const phone = v.PrimaryPhone?.FreeFormNumber || "";

    const hash = generateHash([
      v.DisplayName,
      v.CompanyName,
      email,
      phone
    ]);

    if (existingHashes.has(hash)) continue;

    newRows.push([
      v.Id,
      v.DisplayName,
      v.CompanyName,
      email,
      phone,
      hash
    ]);
  }

  if (!newRows.length) {
    console.log("⚠️ No new vendors to sync");
    return;
  }

  await addRows(realmId, "Vendors", newRows);

  console.log(`✅ Synced ${newRows.length} vendors`);
}

module.exports = { syncVendors };