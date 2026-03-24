
//routes/qboSyncRoutes.js

const express = require("express");

const { queryQuickBooks } = require("../services/qbo/qboApiService");
const { getGraphToken } = require("../services/excel/excelGraphService");
const { replaceTableRows } = require("../services/excel/excelBulkWriter");

const syncTables = require("../config/syncTables");

const router = express.Router();


/*
--------------------------------------------------
UTILITY FUNCTION
SYNC ONE TABLE
--------------------------------------------------
*/
async function syncSingleTable(realmId, excelUser, tableName) {

  const table = syncTables[tableName];

  if (!table) {
    throw new Error(`Unknown table: ${tableName}`);
  }

  const excelFileId = process.env.EXCEL_FILE_ID;

  console.log(`Syncing ${tableName}`);

  const graphToken = await getGraphToken(excelUser);

  const result = await queryQuickBooks(
    realmId,
    table.query
  );

  const records =
    result?.QueryResponse?.[table.entity] || [];

  console.log(`${tableName} records from QBO:`, records.length);

  if (!records.length) {
    return 0;
  }

  const rows = records.map(table.map);

  await replaceTableRows(
    graphToken,
    excelUser,
    excelFileId,
    tableName,
    rows
  );

  console.log(`${tableName}: ${rows.length} rows synced`);

  return rows.length;

}


/*
--------------------------------------------------
TEST: FETCH CUSTOMERS FROM QBO ONLY
--------------------------------------------------
*/
router.get("/qbo/company/:realmId/customers", async (req, res) => {

  try {

    const { realmId } = req.params;
    const limit = parseInt(req.query.limit) || 10;

    const query = `
      SELECT
        Id,
        DisplayName,
        Balance
      FROM Customer
      STARTPOSITION 1
      MAXRESULTS ${limit}
    `;

    const result = await queryQuickBooks(realmId, query);

    const customers = result?.QueryResponse?.Customer || [];

    res.json({
      count: customers.length,
      customers
    });

  } catch (error) {

    console.error("Customer query error:", error);

    res.status(500).json({ error: "Failed to fetch customers" });

  }

});


/*
--------------------------------------------------
SYNC CUSTOMERS ONLY
--------------------------------------------------
*/
router.get("/customers/:realmId", async (req, res) => {

  try {

    const { realmId } = req.params;
    const excelUser = req.query.excelUser;

    if (!excelUser) {
      return res.status(400).json({
        error: "excelUser is required"
      });
    }

    const rows = await syncSingleTable(
      realmId,
      excelUser,
      "Customers"
    );

    res.json({
      table: "Customers",
      rowsSynced: rows
    });

  } catch (error) {

    console.error("Customers sync error:", error);

    res.status(500).json({
      error: error.message
    });

  }

});


/*
--------------------------------------------------
SYNC INVOICES
--------------------------------------------------
*/
router.get("/invoices/:realmId", async (req, res) => {

  try {

    const { realmId } = req.params;
    const excelUser = req.query.excelUser;

    const rows = await syncSingleTable(
      realmId,
      excelUser,
      "Invoices"
    );

    res.json({
      table: "Invoices",
      rowsSynced: rows
    });

  } catch (error) {

    console.error("Invoices sync error:", error);

    res.status(500).json({
      error: error.message
    });

  }

});


/*
--------------------------------------------------
SYNC BILLS
--------------------------------------------------
*/
router.get("/bills/:realmId", async (req, res) => {

  try {

    const { realmId } = req.params;
    const excelUser = req.query.excelUser;

    const rows = await syncSingleTable(
      realmId,
      excelUser,
      "Bills"
    );

    res.json({
      table: "Bills",
      rowsSynced: rows
    });

  } catch (error) {

    console.error("Bills sync error:", error);

    res.status(500).json({
      error: error.message
    });

  }

});


/*
--------------------------------------------------
SYNC ACCOUNTS
--------------------------------------------------
*/
router.get("/accounts/:realmId", async (req, res) => {

  try {

    const { realmId } = req.params;
    const excelUser = req.query.excelUser;

    const rows = await syncSingleTable(
      realmId,
      excelUser,
      "Accounts"
    );

    res.json({
      table: "Accounts",
      rowsSynced: rows
    });

  } catch (error) {

    console.error("Accounts sync error:", error);

    res.status(500).json({
      error: error.message
    });

  }

});


/*
--------------------------------------------------
FULL SYNC
--------------------------------------------------
*/
router.get("/full/:realmId", async (req, res) => {

  try {

    const { realmId } = req.params;
    const excelUser = req.query.excelUser;

    const metrics = {};

    for (const tableName of Object.keys(syncTables)) {

      const count = await syncSingleTable(
        realmId,
        excelUser,
        tableName
      );

      metrics[tableName] = count;

    }

    res.json({
      message: "Full sync completed",
      metrics
    });

  } catch (error) {

    console.error("Full sync error:", error);

    res.status(500).json({
      error: error.message
    });

  }

});


module.exports = router;