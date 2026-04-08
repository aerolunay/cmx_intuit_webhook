const express = require("express");
const router = express.Router();

const { queryQuickBooks } = require("../services/qbo/qboApiService");

const {
  getWorkbookTables,
  getTableRowsNormalized
} = require("../services/excel/graphService");

/*
========================================
TEST QBO
========================================
*/
router.get("/test-qbo/:realmId", async (req, res) => {
  try {
    const { realmId } = req.params;

    const data = await queryQuickBooks(
      realmId,
      "SELECT * FROM Customer MAXRESULTS 1"
    );

    res.json({
      success: true,
      source: "QBO",
      data
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

/*
========================================
TEST EXCEL TABLES
========================================
*/
router.get("/test-excel/:realmId", async (req, res) => {
  try {
    const { realmId } = req.params;

    const data = await getWorkbookTables(realmId);

    res.json({
      success: true,
      source: "EXCEL_TABLES",
      data
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

/*
========================================
TEST EXCEL ROWS
========================================
*/
router.get("/test-excel-rows/:realmId/:table", async (req, res) => {
  try {
    const { realmId, table } = req.params;

    const rows = await getTableRowsNormalized(realmId, table);

    res.json({
      success: true,
      source: "EXCEL_ROWS",
      table,
      count: rows.length,
      rows
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

const { syncCustomers } = require("../services/sync/datasetProcessors/customersProcessor");

/*
========================================
SYNC CUSTOMERS (TEST)
========================================
*/
router.get("/sync-customers/:realmId", async (req, res) => {
  try {
    const { realmId } = req.params;

    console.log("🚀 Triggering Customers Sync...");

    await syncCustomers({ realmId });

    res.json({
      success: true,
      message: "Customers sync completed"
    });

  } catch (err) {
    console.error("❌ Sync error:", err.message);

    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});


/*
========================================
SYNC VENDORS (TEST)
========================================
*/

const { syncVendors } = require("../services/sync/datasetProcessors/vendorsProcessor");

router.get("/sync-vendors/:realmId", async (req, res) => {
  try {
    await syncVendors({ realmId: req.params.realmId });

    res.json({ success: true, message: "Vendors sync completed" });

  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, error: err.message });
  }
});

const { syncItems } = require("../services/sync/datasetProcessors/itemsProcessor");

router.get("/sync-items/:realmId", async (req, res) => {
  try {
    await syncItems({ realmId: req.params.realmId });

    res.json({ success: true });

  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

const { syncAccounts } = require("../services/sync/datasetProcessors/accountsProcessor");

router.get("/sync-accounts/:realmId", async (req, res) => {
  try {
    await syncAccounts({ realmId: req.params.realmId });

    res.json({ success: true });

  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

const { syncInvoices } = require("../services/sync/datasetProcessors/invoicesProcessor");

router.get("/sync-invoices/:realmId", async (req, res) => {
  try {
    await syncInvoices({ realmId: req.params.realmId });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

const { syncBills } = require("../services/sync/datasetProcessors/billsProcessor");

router.get("/sync-bills/:realmId", async (req, res) => {
  try {
    await syncBills({ realmId: req.params.realmId });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;