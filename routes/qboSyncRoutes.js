const express = require("express");
const { queryQuickBooksAll } = require("../services/qboApiService");

const router = express.Router();

/*
--------------------------------------------------
Customers
--------------------------------------------------
*/
router.get("/qbo/company/:realmId/customers", async (req, res) => {
  try {

    const { realmId } = req.params;

    const customers = await queryQuickBooksAll(
      realmId,
      "SELECT * FROM Customer"
    );

    const clean = customers.map(c => ({
      id: c.Id,
      name: c.DisplayName,
      email: c.PrimaryEmailAddr?.Address || null,
      phone: c.PrimaryPhone?.FreeFormNumber || null,
      balance: c.Balance || 0,
      active: c.Active
    }));

    res.json(clean);

  } catch (error) {

    console.error(
      "Customers query error:",
      JSON.stringify(error.response?.data || error.message, null, 2)
    );

    res.status(500).json({ error: "Failed to fetch customers" });
  }
});


/*
--------------------------------------------------
Sales & Get Paid (Invoices)
--------------------------------------------------
*/
router.get("/qbo/company/:realmId/invoices", async (req, res) => {
  try {

    const { realmId } = req.params;

    const invoices = await queryQuickBooksAll(
      realmId,
      "SELECT * FROM Invoice"
    );

    const clean = invoices.map(i => ({
      id: i.Id,
      docNumber: i.DocNumber,
      customer: i.CustomerRef?.name || null,
      date: i.TxnDate,
      total: i.TotalAmt,
      balance: i.Balance,
      status: i.Balance > 0 ? "Open" : "Paid"
    }));

    res.json(clean);

  } catch (error) {

    console.error(
      "Invoices query error:",
      JSON.stringify(error.response?.data || error.message, null, 2)
    );

    res.status(500).json({ error: "Failed to fetch invoices" });
  }
});


/*
--------------------------------------------------
Expenses & Pay Bills (Bills)
--------------------------------------------------
*/
router.get("/qbo/company/:realmId/bills", async (req, res) => {
  try {

    const { realmId } = req.params;

    const bills = await queryQuickBooksAll(
      realmId,
      "SELECT * FROM Bill"
    );

    const clean = bills.map(b => ({
      id: b.Id,
      vendor: b.VendorRef?.name || null,
      date: b.TxnDate,
      dueDate: b.DueDate,
      total: b.TotalAmt,
      balance: b.Balance
    }));

    res.json(clean);

  } catch (error) {

    console.error(
      "Bills query error:",
      JSON.stringify(error.response?.data || error.message, null, 2)
    );

    res.status(500).json({ error: "Failed to fetch bills" });
  }
});


/*
--------------------------------------------------
Accounting (Chart of Accounts)
--------------------------------------------------
*/
router.get("/qbo/company/:realmId/accounts", async (req, res) => {
  try {

    const { realmId } = req.params;

    const accounts = await queryQuickBooksAll(
      realmId,
      "SELECT * FROM Account"
    );

    const clean = accounts.map(a => ({
      id: a.Id,
      name: a.Name,
      type: a.AccountType,
      subtype: a.AccountSubType,
      classification: a.Classification,
      active: a.Active
    }));

    res.json(clean);

  } catch (error) {

    console.error(
      "Accounts query error:",
      JSON.stringify(error.response?.data || error.message, null, 2)
    );

    res.status(500).json({ error: "Failed to fetch accounts" });
  }
});


/*
--------------------------------------------------
Dashboard (Combined Endpoint)
--------------------------------------------------
*/
router.get("/qbo/company/:realmId/dashboard", async (req, res) => {
  try {

    const { realmId } = req.params;

    const [customers, invoices, bills] = await Promise.all([
      queryQuickBooksAll(realmId, "SELECT * FROM Customer"),
      queryQuickBooksAll(realmId, "SELECT * FROM Invoice"),
      queryQuickBooksAll(realmId, "SELECT * FROM Bill")
    ]);

    const totalReceivable = invoices.reduce(
      (sum, i) => sum + (i.Balance || 0),
      0
    );

    const totalPayable = bills.reduce(
      (sum, b) => sum + (b.Balance || 0),
      0
    );

    res.json({
      metrics: {
        customers: customers.length,
        invoices: invoices.length,
        bills: bills.length,
        accountsReceivable: totalReceivable,
        accountsPayable: totalPayable
      },
      data: {
        customers,
        invoices,
        bills
      }
    });

  } catch (error) {

    console.error(
      "Dashboard query error:",
      JSON.stringify(error.response?.data || error.message, null, 2)
    );

    res.status(500).json({ error: "Failed to fetch dashboard data" });
  }
});


/*
--------------------------------------------------
POST Prep (Future Write Operations)
--------------------------------------------------
*/

router.post("/qbo/company/:realmId/customer", async (req, res) => {

  res.json({
    message: "POST customer endpoint ready",
    payload: req.body
  });

});


router.post("/qbo/company/:realmId/invoice", async (req, res) => {

  res.json({
    message: "POST invoice endpoint ready",
    payload: req.body
  });

});


module.exports = router;