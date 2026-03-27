const { queryQuickBooks } = require("../../qbo/qboApiService");
const { generateHash } = require("../../../utils/hash");

const {
  ensureTable,
  getTableRows,
  addRows
} = require("../../excel/graphService");

/*
========================================
SYNC CUSTOMERS
========================================
*/
async function syncCustomers({ realmId }) {

  console.log("👤 Syncing Customers...");

  /*
  ========================================
  🔥 ENSURE TABLE EXISTS + VALID
  ========================================
  */
  const tableCheck = await ensureTable(realmId, "Customers", [
    "ID",
    "DisplayName",
    "CompanyName",
    "Email",
    "Phone",
    "Hash"
  ]);

  if (!tableCheck.validated) {
    console.error("❌ Customers table structure mismatch:", tableCheck.existingCols);

    throw new Error(
      "Customers table structure mismatch. Please fix Excel columns."
    );
  }

  /*
  ========================================
  GET QB CUSTOMERS
  ========================================
  */
  const data = await queryQuickBooks(
    realmId,
    "SELECT * FROM Customer MAXRESULTS 1000"
  );

  const customers = data.Customer || [];

  if (!customers.length) {
    console.log("⚠️ No customers found");
    return;
  }

  /*
  ========================================
  GET EXISTING EXCEL ROWS (FOR DEDUPE)
  ========================================
  */
  let existingHashes = new Set();

  try {
    const existing = await getTableRows(realmId, "Customers");

    const rows = existing?.value || [];

    rows.forEach(r => {
      const hash = r.values?.[0]?.[5]; // Hash column index
      if (hash) existingHashes.add(hash);
    });

  } catch (err) {
    console.warn("⚠️ Could not fetch existing rows (table may be empty)");
  }

  /*
  ========================================
  PREPARE NEW ROWS
  ========================================
  */
  const newRows = [];

  for (const c of customers) {

    const email = c.PrimaryEmailAddr?.Address || "";
    const phone = c.PrimaryPhone?.FreeFormNumber || "";

    const hash = generateHash([
      c.DisplayName,
      c.CompanyName,
      email,
      phone
    ]);

    // 🔥 DEDUPE CHECK
    if (existingHashes.has(hash)) {
      continue;
    }

    newRows.push([
      c.Id,
      c.DisplayName,
      c.CompanyName,
      email,
      phone,
      hash
    ]);
  }

  if (!newRows.length) {
    console.log("⚠️ No new customers to sync");
    return;
  }

  /*
  ========================================
  ADD TO EXCEL
  ========================================
  */
  await addRows(realmId, "Customers", newRows);

  console.log(`✅ Synced ${newRows.length} new customers`);
}

module.exports = {
  syncCustomers
};