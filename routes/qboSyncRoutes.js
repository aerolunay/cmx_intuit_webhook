// // routes/qboSyncRoutes.js

// const express = require("express");

// const { queryQuickBooks } = require("../services/qbo/qboApiService");
// const { getGraphToken } = require("../services/excel/excelGraphService");
// const { replaceTableRows } = require("../services/excel/excelBulkWriter");

// const syncTables = require("../config/syncTables");
// const pool = require("../config/db");

// const router = express.Router();


// /*
// --------------------------------------------------
// GET QB ↔ EXCEL MAPPING
// --------------------------------------------------
// */
// async function getMapping(realmId) {

//   const [rows] = await pool.execute(
//     `SELECT * FROM qbo_excel_mappings WHERE realm_id = ?`,
//     [realmId]
//   );

//   if (!rows.length) {
//     throw new Error("No mapping found for this QuickBooks account");
//   }

//   return rows[0];
// }


// /*
// --------------------------------------------------
// SYNC ONE TABLE (MULTI-USER READY)
// --------------------------------------------------
// */
// async function syncSingleTable(realmId, tableName) {

//   const table = syncTables[tableName];

//   if (!table) {
//     throw new Error(`Unknown table: ${tableName}`);
//   }

//   // 🔥 GET MAPPING
//   const mapping = await getMapping(realmId);

//   const excelUser = mapping.excel_user;
//   const excelFileId = mapping.file_id;

//   console.log(`Syncing ${tableName} for`, excelUser);

//   // 🔥 GET GRAPH TOKEN (PER USER)
//   const graphToken = await getGraphToken(excelUser);

//   // 🔥 GET QB DATA
//   const result = await queryQuickBooks(
//     realmId,
//     table.query
//   );

//   const records =
//     result?.QueryResponse?.[table.entity] || [];

//   console.log(`${tableName} records:`, records.length);

//   if (!records.length) return 0;

//   const rows = records.map(table.map);

//   // 🔥 WRITE TO USER-SPECIFIC EXCEL FILE
//   await replaceTableRows(
//     graphToken,
//     excelUser,
//     excelFileId,
//     tableName,
//     rows
//   );

//   console.log(`${tableName}: ${rows.length} rows synced`);

//   return rows.length;
// }


// /*
// --------------------------------------------------
// TEST: FETCH CUSTOMERS FROM QBO ONLY
// --------------------------------------------------
// */
// router.get("/qbo/company/:realmId/customers", async (req, res) => {

//   try {

//     const { realmId } = req.params;

//     const query = `
//       SELECT Id, DisplayName, Balance
//       FROM Customer
//       STARTPOSITION 1
//       MAXRESULTS 10
//     `;

//     const result = await queryQuickBooks(realmId, query);

//     const customers = result?.QueryResponse?.Customer || [];

//     res.json({
//       success: true,
//       count: customers.length,
//       customers
//     });

//   } catch (error) {

//     console.error("Customer query error:", error);

//     res.status(500).json({
//       success: false,
//       error: "Failed to fetch customers"
//     });

//   }

// });


// /*
// --------------------------------------------------
// SYNC CUSTOMERS
// --------------------------------------------------
// */
// router.get("/customers/:realmId", async (req, res) => {

//   try {

//     const { realmId } = req.params;

//     const rows = await syncSingleTable(
//       realmId,
//       "Customers"
//     );

//     res.json({
//       success: true,
//       table: "Customers",
//       rowsSynced: rows
//     });

//   } catch (error) {

//     console.error("Customers sync error:", error);

//     res.status(500).json({
//       success: false,
//       error: error.message
//     });

//   }

// });


// /*
// --------------------------------------------------
// SYNC INVOICES
// --------------------------------------------------
// */
// router.get("/invoices/:realmId", async (req, res) => {

//   try {

//     const { realmId } = req.params;

//     const rows = await syncSingleTable(
//       realmId,
//       "Invoices"
//     );

//     res.json({
//       success: true,
//       table: "Invoices",
//       rowsSynced: rows
//     });

//   } catch (error) {

//     console.error("Invoices sync error:", error);

//     res.status(500).json({
//       success: false,
//       error: error.message
//     });

//   }

// });


// /*
// --------------------------------------------------
// SYNC BILLS
// --------------------------------------------------
// */
// router.get("/bills/:realmId", async (req, res) => {

//   try {

//     const { realmId } = req.params;

//     const rows = await syncSingleTable(
//       realmId,
//       "Bills"
//     );

//     res.json({
//       success: true,
//       table: "Bills",
//       rowsSynced: rows
//     });

//   } catch (error) {

//     console.error("Bills sync error:", error);

//     res.status(500).json({
//       success: false,
//       error: error.message
//     });

//   }

// });


// /*
// --------------------------------------------------
// SYNC ACCOUNTS
// --------------------------------------------------
// */
// router.get("/accounts/:realmId", async (req, res) => {

//   try {

//     const { realmId } = req.params;

//     const rows = await syncSingleTable(
//       realmId,
//       "Accounts"
//     );

//     res.json({
//       success: true,
//       table: "Accounts",
//       rowsSynced: rows
//     });

//   } catch (error) {

//     console.error("Accounts sync error:", error);

//     res.status(500).json({
//       success: false,
//       error: error.message
//     });

//   }

// });


// /*
// --------------------------------------------------
// FULL SYNC
// --------------------------------------------------
// */
// router.get("/full/:realmId", async (req, res) => {

//   try {

//     const { realmId } = req.params;

//     const metrics = {};

//     for (const tableName of Object.keys(syncTables)) {

//       const count = await syncSingleTable(
//         realmId,
//         tableName
//       );

//       metrics[tableName] = count;
//     }

//     res.json({
//       success: true,
//       message: "Full sync completed",
//       metrics
//     });

//   } catch (error) {

//     console.error("Full sync error:", error);

//     res.status(500).json({
//       success: false,
//       error: error.message
//     });

//   }

// });


// /*
// --------------------------------------------------
// EXCEL → QBO (MULTI-USER FIXED)
// --------------------------------------------------
// */
// router.post("/excel-to-qbo/customers/:realmId", async (req, res) => {

//   try {

//     const { realmId } = req.params;

//     const mapping = await getMapping(realmId);

//     const excelUser = mapping.excel_user;
//     const fileId = mapping.file_id;

//     const { getGraphToken } = require("../services/excel/excelGraphService");
//     const { getRows, createSession } = require("../services/excel/excelBulkWriter");
//     const { createCustomer, updateCustomer } = require("../services/qbo/qboWriteService");

//     const graphToken = await getGraphToken(excelUser);
//     const sessionId = await createSession(graphToken, excelUser, fileId);

//     const rows = await getRows(
//       graphToken,
//       excelUser,
//       fileId,
//       "Customers",
//       sessionId
//     );

//     let created = 0;
//     let updated = 0;

//     for (const row of rows) {

//       const [
//         id,
//         name,
//         email,
//         phone,
//         balance,
//         sync_status,
//         source
//       ] = row.values[0];

//       const status = String(sync_status).trim().toUpperCase();
//       const src = String(source).trim().toUpperCase();

//       if (src !== "EXCEL" || !["NEW", "UPDATE"].includes(status)) {
//         continue;
//       }

//       if (status === "NEW") {
//         await createCustomer(realmId, {
//           DisplayName: `${name} - ${Date.now()}`
//         });
//         created++;
//       }

//       if (status === "UPDATE" && id) {
//         await updateCustomer(realmId, id, {
//           DisplayName: name
//         });
//         updated++;
//       }
//     }

//     res.json({
//       success: true,
//       message: "Excel → QB sync complete",
//       created,
//       updated
//     });

//   } catch (error) {

//     console.error("Excel → QB error:", error);

//     res.status(500).json({
//       success: false,
//       error: error.message
//     });

//   }

// });

// module.exports = router;



// routes/qboSyncRoutes.js

const express = require("express");
const pool = require("../config/db");
const syncTables = require("../config/syncTables");

const { queryQuickBooks } = require("../services/qbo/qboApiService");
const { getGraphToken } = require("../services/excel/excelGraphService");
const { replaceTableRows, getRows, createSession } = require("../services/excel/excelBulkWriter");
const { createCustomer, updateCustomer } = require("../services/qbo/qboWriteService");
const { handleExcelAuthError } = require("../utils/excelAuthHandler");

const router = express.Router();

async function getMapping(realmId) {
  const [rows] = await pool.execute(
    `
    SELECT realm_id, excel_user, file_id, file_name
    FROM qb_excel_connections
    WHERE realm_id = ?
    LIMIT 1
    `,
    [realmId]
  );

  if (!rows.length) {
    throw new Error("No Excel mapping found for this QuickBooks account");
  }

  return rows[0];
}

async function syncSingleTable(realmId, tableName) {
  const table = syncTables[tableName];
  if (!table) {
    throw new Error(`Unknown table: ${tableName}`);
  }

  const mapping = await getMapping(realmId);
  const excelUser = mapping.excel_user;
  const excelFileId = mapping.file_id;

  const graphToken = await getGraphToken(excelUser);

  // queryQuickBooks already returns QueryResponse
  const queryResponse = await queryQuickBooks(realmId, table.query);
  const records = queryResponse?.[table.entity] || [];

  if (!records.length) return 0;

  const rows = records.map(table.map);

  await replaceTableRows(
    graphToken,
    excelUser,
    excelFileId,
    tableName,
    rows
  );

  return rows.length;
}

router.get("/customers/:realmId", async (req, res) => {
  try {
    const rows = await syncSingleTable(req.params.realmId, "Customers");
    res.json({ success: true, table: "Customers", rowsSynced: rows });
  } catch (error) {
    const mapping = await getMapping(req.params.realmId).catch(() => null);

    const handled = handleExcelAuthError(req, res, error, mapping);
    if (handled) return;

    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

router.get("/invoices/:realmId", async (req, res) => {
  try {
    const rows = await syncSingleTable(req.params.realmId, "Invoices");
    res.json({ success: true, table: "Invoices", rowsSynced: rows });
  } catch (error) {
    const mapping = await getMapping(req.params.realmId).catch(() => null);

    const handled = handleExcelAuthError(req, res, error, mapping);
    if (handled) return;

    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

router.get("/bills/:realmId", async (req, res) => {
  try {
    const rows = await syncSingleTable(req.params.realmId, "Bills");
    res.json({ success: true, table: "Bills", rowsSynced: rows });
  } catch (error) {
    const mapping = await getMapping(req.params.realmId).catch(() => null);

    const handled = handleExcelAuthError(req, res, error, mapping);
    if (handled) return;

    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

router.get("/accounts/:realmId", async (req, res) => {
  try {
    const rows = await syncSingleTable(req.params.realmId, "Accounts");
    res.json({ success: true, table: "Accounts", rowsSynced: rows });
  } catch (error) {
    const mapping = await getMapping(req.params.realmId).catch(() => null);

    const handled = handleExcelAuthError(req, res, error, mapping);
    if (handled) return;

    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

router.get("/full/:realmId", async (req, res) => {
  try {
    const metrics = {};
    for (const tableName of Object.keys(syncTables)) {
      metrics[tableName] = await syncSingleTable(req.params.realmId, tableName);
    }

    res.json({
      success: true,
      message: "Full sync completed",
      metrics
    });
  } catch (error) {
    const mapping = await getMapping(req.params.realmId).catch(() => null);

    const handled = handleExcelAuthError(req, res, error, mapping);
    if (handled) return;

    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

router.post("/excel-to-qbo/customers/:realmId", async (req, res) => {
  try {
    const { realmId } = req.params;
    const mapping = await getMapping(realmId);

    const graphToken = await getGraphToken(mapping.excel_user);
    const sessionId = await createSession(graphToken, mapping.excel_user, mapping.file_id);

    const rows = await getRows(
      graphToken,
      mapping.excel_user,
      mapping.file_id,
      "Customers",
      sessionId
    );

    let created = 0;
    let updated = 0;

    for (const row of rows) {
      const values = row.values?.[0] || [];

      const [
        id,
        displayName,
        companyName,
        email,
        phone,
        balance,
        sync_status,
        source
      ] = values;

      const status = String(sync_status || "").trim().toUpperCase();
      const src = String(source || "").trim().toUpperCase();

      if (src !== "EXCEL" || !["NEW", "UPDATE"].includes(status)) {
        continue;
      }

      if (status === "NEW") {
        await createCustomer(realmId, {
          DisplayName: displayName || companyName || `Customer-${Date.now()}`,
          CompanyName: companyName || "",
          PrimaryEmailAddr: email ? { Address: email } : undefined,
          PrimaryPhone: phone ? { FreeFormNumber: phone } : undefined
        });
        created++;
      }

      if (status === "UPDATE" && id) {
        await updateCustomer(realmId, id, {
          DisplayName: displayName || companyName || "",
          CompanyName: companyName || "",
          PrimaryEmailAddr: email ? { Address: email } : undefined,
          PrimaryPhone: phone ? { FreeFormNumber: phone } : undefined
        });
        updated++;
      }
    }

    res.json({
      success: true,
      message: "Excel → QBO sync complete",
      created,
      updated
    });
  } catch (error) {
    const mapping = await getMapping(req.params.realmId).catch(() => null);

    const handled = handleExcelAuthError(req, res, error, mapping);
    if (handled) return;

    res.status(500).json({
      success: false,
      error: error.message
    });
  }

});

module.exports = router;