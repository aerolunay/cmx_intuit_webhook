module.exports = {
  Customers: {
    query: "SELECT * FROM Customer MAXRESULTS 1000",
    columns: [
      "Id",
      "DisplayName",
      "CompanyName",
      "PrimaryEmail",
      "PrimaryPhone",
      "_local_hash"
    ]
  },

  Invoices: {
    query: "SELECT * FROM Invoice MAXRESULTS 1000",
    columns: [
      "Id",
      "DocNumber",
      "TxnDate",
      "CustomerRef",
      "TotalAmt",
      "Balance",
      "_local_hash"
    ]
  },

  Bills: {
    query: "SELECT * FROM Bill MAXRESULTS 1000",
    columns: [
      "Id",
      "VendorRef",
      "TxnDate",
      "TotalAmt",
      "Balance",
      "_local_hash"
    ]
  },

  Vendors: {
    query: "SELECT * FROM Vendor MAXRESULTS 1000",
    columns: [
      "Id",
      "DisplayName",
      "PrimaryEmailAddr",
      "PrimaryPhone",
      "_local_hash"
    ]
  },

  Accounts: {
    query: "SELECT * FROM Account MAXRESULTS 1000",
    columns: [
      "Id",
      "Name",
      "AccountType",
      "AccountSubType",
      "_local_hash"
    ]
  },

  Items: {
    query: "SELECT * FROM Item MAXRESULTS 1000",
    columns: [
      "Id",
      "Name",
      "Type",
      "UnitPrice",
      "_local_hash"
    ]
  }
};