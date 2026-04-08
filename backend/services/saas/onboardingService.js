const {
  ensureTable,
  renameWorksheet
} = require("../excel/graphService");

/*
========================================
MAIN ONBOARDING
========================================
*/
async function onboardClient({ realmId, datasets }) {

  console.log("🚀 Onboarding:", realmId);

  /*
  ========================================
  STEP 1 — RENAME WORKSHEET (SAFE)
  ========================================
  */
  try {
    if (typeof renameWorksheet === "function") {
      await renameWorksheet(realmId, "Data");
    }
  } catch (err) {
    console.warn("⚠️ Worksheet rename skipped:", err.message);
  }

  /*
  ========================================
  🔥 CENTRALIZED DATASET SCHEMAS
  ========================================
  */
  const datasetSchemas = {

    Customers: [
      "ID",
      "DisplayName",
      "CompanyName",
      "Email",
      "Phone",
      "Hash",
      "qb_modified_at"
    ],

    Vendors: [
      "ID",
      "DisplayName",
      "CompanyName",
      "Email",
      "Phone",
      "Hash",
      "qb_modified_at"
    ],

    Items: [
      "ID",
      "Name",
      "IncomeAccount",
      "Hash",
      "qb_modified_at"
    ],

    Accounts: [
      "ID",
      "Name",
      "AccountType",
      "AccountSubType",
      "Hash",
      "qb_modified_at"
    ],

    Bills: [
      "BillNo",
      "ID",
      "Vendor",
      "Account",
      "Amount",
      "Hash",
      "qb_modified_at"
    ],

    Invoices: [
      "InvoiceNo",
      "ID",
      "Customer",
      "Item",
      "Qty",
      "UnitPrice",
      "Amount",
      "Hash",
      "qb_modified_at"
    ]
  };

  /*
  ========================================
  STEP 2 — ENSURE TABLES
  ========================================
  */
  for (const dataset of datasets) {

    console.log(`📦 Processing dataset: ${dataset}`);

    const schema = datasetSchemas[dataset];

    if (!schema) {
      console.warn(`⚠️ No schema defined for dataset: ${dataset}`);
      continue;
    }

    try {

      const result = await ensureTable(realmId, dataset, schema);

      /*
      ========================================
      🔥 AUTO-HEAL SCHEMA (IMPORTANT)
      ========================================
      */
      if (!result.validated) {

        console.warn(`⚠️ Schema mismatch detected for ${dataset}`);
        console.warn("Existing:", result.existingCols);
        console.warn("Expected:", schema);

        // OPTIONAL: force recreate (recommended)
        if (result.recreated) {
          console.log(`♻️ Recreated table: ${dataset}`);
        } else {
          console.warn(`⚠️ Table mismatch not auto-fixed for ${dataset}`);
        }
      }

      if (result.created) {
        console.log(`🆕 Created table: ${dataset}`);
      } else {
        console.log(`✅ Table ready: ${dataset}`);
      }

    } catch (err) {

      console.error(`❌ Failed processing ${dataset}:`, err.message);

      // 🔥 Continue onboarding even if one fails
      continue;
    }
  }

  console.log("✅ Onboarding complete");
}

module.exports = {
  onboardClient
};