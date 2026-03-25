const pool = require("../../config/db");
const { queryQuickBooks } = require("../qbo/qboApiService");
const { createVendor } = require("../qbo/qboWriteService");

const {
  syncCustomersToExcel,
  syncAccountsToExcel,
  syncInvoicesToExcel,
  syncBillsToExcel
} = require("./qbToExcelService");

const { getGraphToken } = require("../excel/excelGraphService");
const {
  getRows,
  createSession,
  updateRowByIndex
} = require("../excel/excelBulkWriter");

const {
  createCustomer,
  updateCustomer,
  createAccount,
  updateAccount,
  createInvoice,
  updateInvoice,
  createBill,
  updateBill
} = require("../qbo/qboWriteService");

const crypto = require("crypto");

console.log("✅ excelToQbPoller.js LOADED");

let isRunning = false;

function now() {
  return new Date().toISOString();
}

function safe(v) {
  return v == null ? "" : String(v).trim();
}

function generateHash(values) {
  return crypto
    .createHash("md5")
    .update(values.map(safe).join("|"))
    .digest("hex");
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withTimeout(promise, ms, label) {
  let timer;

  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${ms}ms`));
    }, ms);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    clearTimeout(timer);
  }
}

function rowHasAnyValue(row) {
  const values = row?.values?.[0] || [];
  return values.some((v) => safe(v) !== "");
}

function countRealRows(rows) {
  return rows.filter(rowHasAnyValue).length;
}

function tableHasRealData(rows, keyColumnIndex = 0) {
  return rows.some((row) => {
    const values = row?.values?.[0] || [];
    return safe(values[keyColumnIndex]) !== "";
  });
}

async function processCustomers(ctx) {
  console.log("4️⃣ Processing Customers...");

  const rows = await withTimeout(
    getRows(ctx.graphToken, ctx.excelUser, ctx.fileId, "Customers", ctx.sessionId),
    30000,
    "getRows(Customers for process)"
  );

  let changes = 0;

  for (const row of rows) {
    try {
      const i = row.index;
      const v = row.values?.[0] || [];

      if (v.length < 8) continue;

      const [id, name, companyName, email, phone, balance, local_hash] = v;

      if (!name) continue;

      const newHash = generateHash([name, companyName, email, phone]);

      if (!id) {
        const r = await withTimeout(
          createCustomer(ctx.realmId, {
            DisplayName: name,
            CompanyName: companyName,
            ...(email && { PrimaryEmailAddr: { Address: email } }),
            ...(phone && { PrimaryPhone: { FreeFormNumber: phone } })
          }),
          30000,
          "createCustomer"
        );

        await withTimeout(
          updateRowByIndex(
            ctx.graphToken,
            ctx.excelUser,
            ctx.fileId,
            "Customers",
            i,
            [
              r.Customer.Id,
              name,
              companyName,
              email,
              phone,
              balance,
              newHash,
              now()
            ],
            ctx.sessionId
          ),
          30000,
          "updateRowByIndex(Customers create)"
        );

        changes++;
      } else if ((local_hash || "") !== newHash) {
        await withTimeout(
          updateCustomer(ctx.realmId, id, {
            DisplayName: name,
            CompanyName: companyName,
            ...(email && { PrimaryEmailAddr: { Address: email } }),
            ...(phone && { PrimaryPhone: { FreeFormNumber: phone } })
          }),
          30000,
          "updateCustomer"
        );

        await withTimeout(
          updateRowByIndex(
            ctx.graphToken,
            ctx.excelUser,
            ctx.fileId,
            "Customers",
            i,
            [
              id,
              name,
              companyName,
              email,
              phone,
              balance,
              newHash,
              now()
            ],
            ctx.sessionId
          ),
          30000,
          "updateRowByIndex(Customers update)"
        );

        changes++;
      }
    } catch (err) {
      console.error("❌ Customer row failed:", err.message);
    }
  }

  console.log(`✅ Customers processed. Changes: ${changes}`);
  return changes;
}

async function processAccounts(ctx) {
  console.log("5️⃣ Processing Accounts...");

  const rows = await withTimeout(
    getRows(ctx.graphToken, ctx.excelUser, ctx.fileId, "Accounts", ctx.sessionId),
    30000,
    "getRows(Accounts for process)"
  );

  let changes = 0;

  for (const row of rows) {
    try {
      const i = row.index;
      const v = row.values?.[0] || [];

      if (v.length < 8) continue;

      const [id, name, type, subtype, classification, active, local_hash] = v;

      if (!name) continue;

      const newHash = generateHash([name, type, subtype, classification, active]);

      if (!id) {
        const r = await withTimeout(
          createAccount(ctx.realmId, {
            Name: name,
            AccountType: type || "Expense"
          }),
          30000,
          "createAccount"
        );

        await withTimeout(
          updateRowByIndex(
            ctx.graphToken,
            ctx.excelUser,
            ctx.fileId,
            "Accounts",
            i,
            [
              r.Account.Id,
              name,
              type,
              subtype,
              classification,
              active,
              newHash,
              now()
            ],
            ctx.sessionId
          ),
          30000,
          "updateRowByIndex(Accounts create)"
        );

        changes++;
      } else if ((local_hash || "") !== newHash) {
        await withTimeout(
          updateAccount(ctx.realmId, id, {
            Name: name,
            AccountType: type,
            AccountSubType: subtype,
            Classification: classification,
            Active: active
          }),
          30000,
          "updateAccount"
        );

        await withTimeout(
          updateRowByIndex(
            ctx.graphToken,
            ctx.excelUser,
            ctx.fileId,
            "Accounts",
            i,
            [
              id,
              name,
              type,
              subtype,
              classification,
              active,
              newHash,
              now()
            ],
            ctx.sessionId
          ),
          30000,
          "updateRowByIndex(Accounts update)"
        );

        changes++;
      }
    } catch (err) {
      console.error("❌ Account row failed:", err.message);
    }
  }

  console.log(`✅ Accounts processed. Changes: ${changes}`);
  return changes;
}

async function processInvoices(ctx) {
  console.log("6️⃣ Processing Invoices...");

  const rows = await withTimeout(
    getRows(ctx.graphToken, ctx.excelUser, ctx.fileId, "Invoices", ctx.sessionId),
    30000,
    "getRows(Invoices for process)"
  );

  let changes = 0;

  for (const row of rows) {
    try {
      const i = row.index;
      const v = row.values?.[0] || [];

      if (v.length < 11) continue;

      const [
        id,
        docNumber,
        date,
        customerName,
        customerId,
        itemId,
        total,
        balance,
        status,
        local_hash
      ] = v;

      if (!docNumber || !customerId || !itemId) continue;

      const newHash = generateHash([docNumber, date, customerId, itemId, total]);

      if (!id) {
        const r = await withTimeout(
          createInvoice(ctx.realmId, {
            DocNumber: docNumber,
            TxnDate: date,
            CustomerRef: { value: String(customerId) },
            Line: [{
              Amount: Number(total),
              DetailType: "SalesItemLineDetail",
              SalesItemLineDetail: {
                ItemRef: { value: String(itemId) }
              }
            }]
          }),
          30000,
          "createInvoice"
        );

        await withTimeout(
          updateRowByIndex(
            ctx.graphToken,
            ctx.excelUser,
            ctx.fileId,
            "Invoices",
            i,
            [
              r.Invoice.Id,
              docNumber,
              date,
              customerName,
              customerId,
              itemId,
              total,
              balance,
              status,
              newHash,
              now()
            ],
            ctx.sessionId
          ),
          30000,
          "updateRowByIndex(Invoices create)"
        );

        changes++;
      } else if ((local_hash || "") !== newHash) {
        await withTimeout(
          updateInvoice(ctx.realmId, id, {
            DocNumber: docNumber,
            TxnDate: date,
            CustomerRef: { value: String(customerId) },
            Line: [{
              Amount: Number(total),
              DetailType: "SalesItemLineDetail",
              SalesItemLineDetail: {
                ItemRef: { value: String(itemId) }
              }
            }]
          }),
          30000,
          "updateInvoice"
        );

        await withTimeout(
          updateRowByIndex(
            ctx.graphToken,
            ctx.excelUser,
            ctx.fileId,
            "Invoices",
            i,
            [
              id,
              docNumber,
              date,
              customerName,
              customerId,
              itemId,
              total,
              balance,
              status,
              newHash,
              now()
            ],
            ctx.sessionId
          ),
          30000,
          "updateRowByIndex(Invoices update)"
        );

        changes++;
      }
    } catch (err) {
      console.error("❌ Invoice row failed:", err.message);
    }
  }

  console.log(`✅ Invoices processed. Changes: ${changes}`);
  return changes;
}

async function getDefaultExpenseAccountId(ctx) {
  const rows = await getRows(
    ctx.graphToken,
    ctx.excelUser,
    ctx.fileId,
    "Accounts",
    ctx.sessionId
  );

  for (const row of rows) {
    const v = row.values?.[0] || [];

    if (v.length < 6) continue;

    const [id, name, type] = v;

    if (type === "Expense") {
      console.log(`💡 Using Account: ${name} (${id})`);
      return id;
    }
  }

  throw new Error("No Expense account found in Accounts table");
}

async function getVendorIdByName(ctx, vendorName) {
  const result = await queryQuickBooks(
    ctx.realmId,
    `SELECT Id, DisplayName FROM Vendor WHERE DisplayName = '${vendorName.replace(/'/g, "\\'")}'`
  );

  const vendors =
    result?.Vendor ||
    result?.QueryResponse?.Vendor ||
    [];

  if (!vendors.length) {
    throw new Error(`Vendor not found in QB: ${vendorName}`);
  }

  return vendors[0].Id;
}

async function loadVendorMap(ctx) {
  console.log("📥 Loading Vendors from QB...");

  const result = await queryQuickBooks(
    ctx.realmId,
    `SELECT Id, DisplayName FROM Vendor MAXRESULTS 1000`
  );

  const vendors =
    result?.Vendor ||
    result?.QueryResponse?.Vendor ||
    [];

  const map = {};

  for (const v of vendors) {
    const key = (v.DisplayName || "").toLowerCase().trim();
    if (key) {
      map[key] = v.Id;
    }
  }

  console.log(`✅ Loaded ${vendors.length} vendors`);
  return map;
}

async function processBills(ctx) {
  console.log("7️⃣ Processing Bills...");

  const rows = await withTimeout(
    getRows(ctx.graphToken, ctx.excelUser, ctx.fileId, "Bills", ctx.sessionId),
    30000,
    "getRows(Bills for process)"
  );

  let changes = 0;

  // ✅ Get default expense account from Excel
  const DEFAULT_ACCOUNT_ID = await getDefaultExpenseAccountId(ctx);

  // ============================
  // 🔥 LOAD ALL VENDORS ONCE
  // ============================
  console.log("📥 Loading Vendors from QB...");

  const vendorResult = await queryQuickBooks(
    ctx.realmId,
    `SELECT Id, DisplayName FROM Vendor MAXRESULTS 1000`
  );

  const vendorList =
    vendorResult?.Vendor ||
    vendorResult?.QueryResponse?.Vendor ||
    [];

  const vendorMap = {};

  for (const v of vendorList) {
    const key = (v.DisplayName || "").toLowerCase().trim();
    if (key) {
      vendorMap[key] = v.Id;
    }
  }

  console.log(`✅ Loaded ${vendorList.length} vendors`);

  // ============================
  // PROCESS ROWS
  // ============================
  for (const row of rows) {
    try {
      const i = row.index;
      const v = row.values?.[0] || [];

      if (v.length < 8) continue;

      const [
        id,
        vendor,
        txnDate,
        dueDate,
        total,
        balance,
        local_hash
      ] = v;

      // ============================
      // VALIDATION
      // ============================
      if (!vendor) {
        console.log("⚠️ Skipping → missing vendor");
        continue;
      }

      const amount = Number(total);

      if (!amount || isNaN(amount)) {
        console.log("⚠️ Skipping → invalid amount:", total);
        continue;
      }

      const newHash = generateHash([vendor, txnDate, dueDate, amount]);

      // ============================
      // 🔥 RESOLVE VENDOR (LOCAL MAP)
      // ============================
      const vendorKey = vendor.toLowerCase().trim();
      let vendorId = vendorMap[vendorKey];

      // 🔥 AUTO CREATE IF NOT EXISTS
      if (!vendorId) {
        const created = await createVendor(ctx.realmId, {
          DisplayName: vendor
        });

        vendorId = created.Vendor.Id;
        vendorMap[vendorKey] = vendorId;

        console.log(`🆕 Vendor created: ${vendor} (${vendorId})`);
      }

      const payload = {
        TxnDate: txnDate,
        DueDate: dueDate,
        VendorRef: {
          value: vendorId
        },
        Line: [
          {
            Amount: amount,
            DetailType: "AccountBasedExpenseLineDetail",
            AccountBasedExpenseLineDetail: {
              AccountRef: {
                value: DEFAULT_ACCOUNT_ID
              }
            }
          }
        ]
      };

      // ============================
      // CREATE
      // ============================
      if (!id) {
        const r = await withTimeout(
          createBill(ctx.realmId, payload),
          30000,
          "createBill"
        );

        await updateRowByIndex(
          ctx.graphToken,
          ctx.excelUser,
          ctx.fileId,
          "Bills",
          i,
          [
            r.Bill.Id,
            vendor,
            txnDate,
            dueDate,
            amount,
            balance,
            newHash,
            now()
          ],
          ctx.sessionId
        );

        console.log(`✅ Bill CREATED → ${vendor} (${amount})`);
        changes++;
      }

      // ============================
      // UPDATE
      // ============================
      else if ((local_hash || "") !== newHash) {
        await withTimeout(
          updateBill(ctx.realmId, id, payload),
          30000,
          "updateBill"
        );

        await updateRowByIndex(
          ctx.graphToken,
          ctx.excelUser,
          ctx.fileId,
          "Bills",
          i,
          [
            id,
            vendor,
            txnDate,
            dueDate,
            amount,
            balance,
            newHash,
            now()
          ],
          ctx.sessionId
        );

        console.log(`🔄 Bill UPDATED → ${vendor} (${amount})`);
        changes++;
      }

    } catch (err) {
      console.error("❌ Bill row failed:", err.response?.data || err.message);
    }
  }

  console.log(`✅ Bills processed. Changes: ${changes}`);
  return changes;
}

async function runInitialSync(ctx) {
  console.log("🚀 Running initial QB → Excel sync");

  await withTimeout(
    syncCustomersToExcel(ctx.realmId, ctx.excelUser, ctx.fileId),
    60000,
    "syncCustomersToExcel"
  );
  await sleep(1000);

  await withTimeout(
    syncAccountsToExcel(ctx.realmId, ctx.excelUser, ctx.fileId),
    60000,
    "syncAccountsToExcel"
  );
  await sleep(1000);

  await withTimeout(
    syncInvoicesToExcel(ctx.realmId, ctx.excelUser, ctx.fileId),
    60000,
    "syncInvoicesToExcel"
  );
  await sleep(1000);

  await withTimeout(
    syncBillsToExcel(ctx.realmId, ctx.excelUser, ctx.fileId),
    60000,
    "syncBillsToExcel"
  );

  console.log("✅ Initial QB → Excel sync completed");
}

/* ============================================
   MAIN LOOP
============================================ */
async function runExcelToQbSync() {
  console.log("✅ DEBUG VERSION LOADED - runExcelToQbSync entered");

  if (isRunning) {
    console.log("⚠️ Sync already running, skipping new cycle");
    return;
  }

  isRunning = true;

  try {
    console.log("🔄 Running Excel ↔ QB sync...");

    const [connections] = await withTimeout(
      pool.execute(`
        SELECT * FROM qb_excel_connections
        WHERE is_active = 1
      `),
      30000,
      "load active connections"
    );

    console.log(`📌 Active connections: ${connections.length}`);

    for (const conn of connections) {
      const ctx = {
        excelUser: conn.excel_user,
        fileId: conn.file_id,
        realmId: conn.realm_id
      };

      console.log(`👤 Syncing: ${ctx.excelUser}`);
      console.log(`📄 File ID: ${ctx.fileId}`);
      console.log(`🏢 Realm ID: ${ctx.realmId}`);

      try {
        console.log("1️⃣ Getting Graph token...");
        ctx.graphToken = await withTimeout(
          getGraphToken(ctx.excelUser),
          30000,
          "getGraphToken"
        );
        console.log("✅ Graph token acquired");

        console.log("2️⃣ Creating workbook session...");
        ctx.sessionId = await withTimeout(
          createSession(ctx.graphToken, ctx.excelUser, ctx.fileId),
          30000,
          "createSession"
        );
        console.log("✅ Workbook session created");

        console.log("3️⃣ Reading Customers rows...");

        let customerRows = [];
        let treatAsInitialSync = false;

        try {
          customerRows = await withTimeout(
            getRows(
              ctx.graphToken,
              ctx.excelUser,
              ctx.fileId,
              "Customers",
              ctx.sessionId
            ),
            30000,
            "getRows(Customers)"
          );
        } catch (err) {
          const msg = err?.response?.data?.error?.code || err.message || "";
          if (String(msg).includes("ItemNotFound")) {
            console.log("⚠️ Customers table not found → treating as initial sync");
            treatAsInitialSync = true;
          } else {
            throw err;
          }
        }

        if (!treatAsInitialSync) {
          const realCustomerRows = countRealRows(customerRows);
          const customersHaveIds = tableHasRealData(customerRows, 0);
          const customersHaveNames = tableHasRealData(customerRows, 1);

          console.log(`✅ Customers rows read: ${customerRows.length}`);
          console.log(`✅ Customers real rows: ${realCustomerRows}`);
          console.log(`✅ Customers have Ids: ${customersHaveIds}`);
          console.log(`✅ Customers have DisplayName values: ${customersHaveNames}`);

          if (!realCustomerRows || (!customersHaveIds && !customersHaveNames)) {
            treatAsInitialSync = true;
          }
        }

        if (treatAsInitialSync) {
          await runInitialSync(ctx);
          continue;
        }

        const customerChanges = await processCustomers(ctx);
        await sleep(300);

        const accountChanges = await processAccounts(ctx);
        await sleep(300);

        const invoiceChanges = await processInvoices(ctx);
        await sleep(300);

        const billChanges = await processBills(ctx);

        const changes =
          customerChanges + accountChanges + invoiceChanges + billChanges;

        console.log(`📊 Total Excel → QB changes: ${changes}`);

        if (changes > 0) {
          console.log("🔄 Changes detected → refreshing QB → Excel");

          await withTimeout(
            syncCustomersToExcel(ctx.realmId, ctx.excelUser, ctx.fileId),
            60000,
            "refresh syncCustomersToExcel"
          );
          await sleep(500);

          await withTimeout(
            syncAccountsToExcel(ctx.realmId, ctx.excelUser, ctx.fileId),
            60000,
            "refresh syncAccountsToExcel"
          );
          await sleep(500);

          await withTimeout(
            syncInvoicesToExcel(ctx.realmId, ctx.excelUser, ctx.fileId),
            60000,
            "refresh syncInvoicesToExcel"
          );
          await sleep(500);

          await withTimeout(
            syncBillsToExcel(ctx.realmId, ctx.excelUser, ctx.fileId),
            60000,
            "refresh syncBillsToExcel"
          );

          console.log("✅ Refresh completed");
        } else {
          console.log("ℹ️ No Excel changes detected");
        }
      } catch (err) {
        console.error("❌ Client error:", err.response?.data || err.message);
      }
    }
  } catch (err) {
    console.error("❌ Poller error:", err.response?.data || err.message);
  } finally {
    isRunning = false;
    console.log("🏁 runExcelToQbSync finished");
  }
}

module.exports = { runExcelToQbSync };