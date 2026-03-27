// services/sync/bidirectionalSyncEngine.js

const {
  getWorkbookTables
} = require("../excel/graphService");

const { syncCustomers } = require("./datasetProcessors/customersProcessor");
const { syncInvoices } = require("./datasetProcessors/invoicesProcessor");
const { syncBills } = require("./datasetProcessors/billsProcessor");
const { syncVendors } = require("./datasetProcessors/vendorsProcessor");
const { syncAccounts } = require("./datasetProcessors/accountsProcessor");
const { syncItems } = require("./datasetProcessors/itemsProcessor");

// 🔥 SAFE IMPORT (prevents crash if file not ready)
let progressStore = {};
let initProgress = () => {};
let updateDataset = () => {};
let completeProgress = () => {};
let failDataset = () => {};

try {
  const store = require("./syncProgressStore");

  progressStore = store.progressStore || {}; // 🔥 ensure access
  initProgress = store.initProgress;
  updateDataset = store.updateDataset;
  completeProgress = store.completeProgress;
  failDataset = store.failDataset;

} catch (err) {
  console.warn("⚠️ Progress store not found — running without UI tracking");
}

/*
========================================
RUN SYNC
========================================
*/
async function runSync({ realmId, datasets }) {

  console.log("🚀 Running sync...");
  console.log("👤 Realm:", realmId);
  console.log("📦 Requested datasets:", datasets);

  /*
  ========================================
  INIT PROGRESS
  ========================================
  */
  try {
    initProgress(realmId, datasets);
  } catch {}

  /*
  ========================================
  VALIDATE EXCEL CONNECTION
  ========================================
  */
  let tables;

  try {
    tables = await getWorkbookTables(realmId);

    console.log(
      "📊 Available Tables:",
      tables?.value?.map(t => t.name)
    );

  } catch (err) {
    console.error("❌ Failed to fetch workbook tables:", err.message);

    // mark all failed
    for (const d of datasets) {
      try { failDataset(realmId, d); } catch {}
    }

    // 🔥 mark overall as failed
    if (progressStore[realmId]) {
      progressStore[realmId].status = "failed";
    }

    throw new Error("Excel connection validation failed");
  }

  /*
  ========================================
  DATASET MAP
  ========================================
  */
  const datasetProcessors = {
    Customers: syncCustomers,
    Invoices: syncInvoices,
    Bills: syncBills,
    Vendors: syncVendors,
    Accounts: syncAccounts,
    Items: syncItems
  };

  /*
  ========================================
  EXECUTE DATASETS
  ========================================
  */
  for (const dataset of datasets) {

    const processor = datasetProcessors[dataset];

    if (!processor) {
      console.warn(`⚠️ No processor found for dataset: ${dataset}`);
      continue;
    }

    try {
      console.log(`▶️ Processing: ${dataset}`);

      // 🔥 running
      try { updateDataset(realmId, dataset, "running"); } catch {}

      await processor({ realmId });

      // 🔥 done
      try { updateDataset(realmId, dataset, "done"); } catch {}

      console.log(`✅ Completed: ${dataset}`);

    } catch (err) {

      console.error(`❌ Failed: ${dataset}`, err.message);

      // 🔥 failed dataset
      try { failDataset(realmId, dataset); } catch {}

      continue;
    }
  }

  /*
  ========================================
  FINAL STATUS (🔥 FIX)
  ========================================
  */
  try {

    const hasFailed = progressStore[realmId]?.datasets?.some(
      d => d.status === "failed"
    );

    if (hasFailed) {
      console.log("⚠️ Sync completed with failures");
      if (progressStore[realmId]) {
        progressStore[realmId].status = "failed";
      }
    } else {
      console.log("✅ Sync completed successfully");
      completeProgress(realmId);
    }

  } catch (err) {
    console.warn("⚠️ Failed to finalize progress:", err.message);
  }

  console.log("🏁 Sync finished");
}

module.exports = {
  runSync
};