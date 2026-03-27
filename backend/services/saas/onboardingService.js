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
    await renameWorksheet(realmId, "Data");
  } catch (err) {
    console.warn("⚠️ Worksheet rename skipped:", err.message);
  }

  /*
  ========================================
  DATASET TABLE DEFINITIONS
  ========================================
  */
  const datasetSchemas = {
    Customers: [
      "ID",
      "DisplayName",
      "CompanyName",
      "Email",
      "Phone",
      "Hash"
    ],

    Bills: [
      "ID",
      "Vendor",
      "Amount",
      "Date",
      "Status",
      "Hash"
    ],

    Invoices: [
      "ID",
      "Customer",
      "Amount",
      "Date",
      "Status",
      "Hash"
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

      if (!result.validated) {
        console.error(`❌ Schema mismatch for ${dataset}`, result.existingCols);

        throw new Error(
          `${dataset} table structure mismatch. Please fix Excel.`
        );
      }

      if (result.created) {
        console.log(`🆕 Created table: ${dataset}`);
      } else {
        console.log(`✅ Table ready: ${dataset}`);
      }

    } catch (err) {

      console.error(`❌ Failed processing ${dataset}:`, err.message);

      // 🔥 DO NOT STOP ENTIRE ONBOARDING
      continue;
    }
  }

  console.log("✅ Onboarding complete");
}

module.exports = {
  onboardClient
};