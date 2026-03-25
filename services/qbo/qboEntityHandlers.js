const {
  createCustomer,
  updateCustomer,
  createInvoice,
  createBill,
  createAccount
} = require("./qboWriteService");

/*
--------------------------------------------------
CUSTOMERS
--------------------------------------------------
*/
async function handleCustomer(realmId, data, status) {

  if (status === "NEW") {
    return await createCustomer(realmId, {
      DisplayName: `${data.name} - ${Date.now()}`
    });
  }

  if (status === "UPDATE" && data.id) {
    await updateCustomer(realmId, data.id, {
      DisplayName: data.name,
      PrimaryEmailAddr: data.email ? { Address: data.email } : undefined,
      PrimaryPhone: data.phone ? { FreeFormNumber: data.phone } : undefined
    });
  }

}

/*
--------------------------------------------------
ACCOUNTS
--------------------------------------------------
*/
async function handleAccount(realmId, data, status) {

  if (status === "NEW") {
    return await createAccount(realmId, {
      Name: data.name,
      AccountType: data.type || "Expense"
    });
  }

  // ⚠️ Account update is tricky — skip for now
}

/*
--------------------------------------------------
INVOICES
--------------------------------------------------
*/
async function handleInvoice(realmId, data, status) {

  if (status === "NEW") {

    return await createInvoice(realmId, {
      CustomerRef: { value: data.customerId },
      Line: [
        {
          Amount: Number(data.amount || 0),
          DetailType: "SalesItemLineDetail",
          SalesItemLineDetail: {
            ItemRef: { value: "1" }
          }
        }
      ]
    });

  }

  // ⚠️ UPDATE requires SyncToken → skip for now
}

/*
--------------------------------------------------
BILLS
--------------------------------------------------
*/
async function handleBill(realmId, data, status) {

  if (status === "NEW") {

    return await createBill(realmId, {
      VendorRef: { value: data.vendorId },
      Line: [
        {
          Amount: Number(data.amount || 0),
          DetailType: "AccountBasedExpenseLineDetail",
          AccountBasedExpenseLineDetail: {
            AccountRef: { value: "1" }
          }
        }
      ]
    });

  }

}

module.exports = {
  handleCustomer,
  handleAccount,
  handleInvoice,
  handleBill
};