const pool = require("../core/db");

const { getWorkbookTables } = require("../excel/graphService");

const { syncCustomers } = require("./datasetProcessors/customersProcessor");
const { syncInvoices } = require("./datasetProcessors/invoicesProcessor");
const { syncBills } = require("./datasetProcessors/billsProcessor");
const { syncVendors } = require("./datasetProcessors/vendorsProcessor");
const { syncAccounts } = require("./datasetProcessors/accountsProcessor");
const { syncItems } = require("./datasetProcessors/itemsProcessor");

const {
  STATUS,
  initProgress,
  setStatus,
  updateDataset,
  completeProgress,
  failDataset,
  scheduleCleanup,
} = require("./syncProgressStore");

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
  Items: syncItems,
};

/*
========================================
GET DATASETS FROM DB
========================================
*/
async function getDatasetsFromDB(realmId) {
  const [rows] = await pool.execute(
    `
    SELECT datasets
    FROM qb_excel_connections
    WHERE realm_id = ?
    LIMIT 1
    `,
    [realmId]
  );

  if (!rows.length) return [];

  try {
    const parsed = JSON.parse(rows[0].datasets || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/*
========================================
RUN SYNC
========================================
*/
async function runSync({ realmId, datasets }) {
  console.log("🚀 Running sync...");
  console.log("👤 Realm:", realmId);

  if (!datasets || !Array.isArray(datasets) || datasets.length === 0) {
    datasets = await getDatasetsFromDB(realmId);
  }

  if (!datasets || !Array.isArray(datasets) || datasets.length === 0) {
    console.warn("⚠️ No datasets configured for:", realmId);
    return;
  }

  console.log("📦 Datasets:", datasets);

  initProgress(realmId, datasets);
  setStatus(realmId, STATUS.RUNNING);

  try {
    const tables = await getWorkbookTables(realmId);

    console.log(
      "📊 Available Tables:",
      tables?.value?.map((t) => t.name)
    );
  } catch (err) {
    console.error("❌ Excel validation failed:", err.message);

    for (const d of datasets) {
      failDataset(realmId, d, "Excel connection failed");
    }

    setStatus(realmId, STATUS.FAILED, "Excel connection validation failed");
    scheduleCleanup(realmId);
    return;
  }

  for (const dataset of datasets) {
    const processor = datasetProcessors[dataset];

    if (!processor) {
      console.warn(`⚠️ Unknown dataset: ${dataset}`);
      continue;
    }

    try {
      console.log(`▶️ Processing: ${dataset}`);

      updateDataset(realmId, dataset, STATUS.RUNNING);

      await processor({ realmId });

      updateDataset(realmId, dataset, STATUS.COMPLETE);

      console.log(`✅ Completed: ${dataset}`);

      await new Promise((resolve) => setTimeout(resolve, 400));
    } catch (err) {
      console.error(`❌ Failed: ${dataset}`, err.message);

      failDataset(realmId, dataset, err.message);
      scheduleCleanup(realmId);
      return;
    }
  }

  completeProgress(realmId);
  scheduleCleanup(realmId);

  console.log("🎉 Sync completed successfully");
}

module.exports = {
  runSync,
};