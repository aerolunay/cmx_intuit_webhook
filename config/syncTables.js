// config/syncTables.js

module.exports = {

  Customers: {
    entity: "Customer",
    query: `
      SELECT
        Id,
        DisplayName,
        CompanyName,
        PrimaryEmailAddr,
        PrimaryPhone,
        Balance
      FROM Customer
      STARTPOSITION 1
      MAXRESULTS 1000
    `,
    map: (c) => [
      c.Id,
      c.DisplayName || "",
      c.CompanyName || "",
      c.PrimaryEmailAddr?.Address || "",
      c.PrimaryPhone?.FreeFormNumber || "",
      c.Balance || 0,

      "SYNCED",
      "QB",
      new Date().toISOString()
    ]
  },


  Invoices: {
    entity: "Invoice",
    query: `
      SELECT
        Id,
        DocNumber,
        TxnDate,
        CustomerRef,
        TotalAmt,
        Balance,
        PrivateNote
      FROM Invoice
      STARTPOSITION 1
      MAXRESULTS 1000
    `,
    map: (i) => [
      i.Id,
      i.DocNumber || "",
      i.TxnDate || "",
      i.CustomerRef?.name || "",
      i.TotalAmt || 0,
      i.Balance || 0,
      i.PrivateNote || "",
      "SYNCED",
      "QB",
      new Date().toISOString()
    ]
  },


  Bills: {
    entity: "Bill",
    query: `
      SELECT
        Id,
        VendorRef,
        TxnDate,
        DueDate,
        TotalAmt,
        Balance
      FROM Bill
      STARTPOSITION 1
      MAXRESULTS 1000
    `,
    map: (b) => [
      b.Id,
      b.VendorRef?.name || "",
      b.TxnDate || "",
      b.DueDate || "",
      Number(b.TotalAmt || 0),
      Number(b.Balance || 0),
      "SYNCED",
      "QB",
      new Date().toISOString()
    ]
  },

  Accounts: {
    entity: "Account",
    query: `
      SELECT
        Id,
        Name,
        AccountType,
        AccountSubType,
        Classification,
        Active
      FROM Account
      STARTPOSITION 1
      MAXRESULTS 1000
    `,
    map: (a) => [
      a.Id,
      a.Name || "",
      a.AccountType || "",
      a.AccountSubType || "",
      a.Classification || "",
      a.Active ?? true,
      "SYNCED",
      "QB",
      new Date().toISOString()
    ]
  }

};