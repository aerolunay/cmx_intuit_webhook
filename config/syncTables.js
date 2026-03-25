const crypto = require("crypto");

function makeHash(values) {
  return crypto
    .createHash("md5")
    .update(values.map(v => (v ?? "").toString().trim()).join("|"))
    .digest("hex");
}

function now() {
  return new Date().toISOString();
}

module.exports = {

  Customers: {
    entity: "Customer",
    query: `
      SELECT Id, DisplayName, CompanyName, PrimaryEmailAddr, PrimaryPhone, Balance
      FROM Customer
      STARTPOSITION 1
      MAXRESULTS 1000
    `,
    map: (c) => {

      const email = c.PrimaryEmailAddr?.Address || "";
      const phone = c.PrimaryPhone?.FreeFormNumber || "";

      const hash = makeHash([
        c.DisplayName,
        c.CompanyName,
        email,
        phone
      ]);

      return [
        c.Id,
        c.DisplayName || "",
        c.CompanyName || "",
        email,
        phone,
        Number(c.Balance || 0),
        hash,
        now()
      ];
    }
  },

  Accounts: {
    entity: "Account",
    query: `
      SELECT Id, Name, AccountType, AccountSubType, Classification, Active
      FROM Account
      STARTPOSITION 1
      MAXRESULTS 1000
    `,
    map: (a) => {

      const hash = makeHash([
        a.Name,
        a.AccountType,
        a.AccountSubType,
        a.Classification,
        a.Active
      ]);

      return [
        a.Id,
        a.Name || "",
        a.AccountType || "",
        a.AccountSubType || "",
        a.Classification || "",
        a.Active ?? true,
        hash,
        now()
      ];
    }
  },

  Invoices: {
    entity: "Invoice",
    query: `
      SELECT Id, DocNumber, TxnDate, CustomerRef, TotalAmt, Balance
      FROM Invoice
      STARTPOSITION 1
      MAXRESULTS 1000
    `,
    map: (i) => {

      const customerId = i.CustomerRef?.value || "";
      const customerName = i.CustomerRef?.name || "";

      // 🔥 IMPORTANT: REMOVE Line usage
      const itemId = "";

      const hash = makeHash([
        i.DocNumber,
        i.TxnDate,
        customerId,
        itemId,
        i.TotalAmt
      ]);

      return [
        i.Id,
        i.DocNumber || "",
        i.TxnDate || "",
        customerName,
        customerId,
        itemId,
        Number(i.TotalAmt || 0),
        Number(i.Balance || 0),
        "",
        hash,
        now()
      ];
    }
  },

  Bills: {
    entity: "Bill",
    query: `
      SELECT Id, VendorRef, TxnDate, DueDate, TotalAmt, Balance
      FROM Bill
      STARTPOSITION 1
      MAXRESULTS 1000
    `,
    map: (b) => {

      const vendor = b.VendorRef?.name || "";

      const hash = makeHash([
        vendor,
        b.TxnDate,
        b.DueDate,
        b.TotalAmt
      ]);

      return [
        b.Id,
        vendor,
        b.TxnDate || "",
        b.DueDate || "",
        Number(b.TotalAmt || 0),
        Number(b.Balance || 0),
        hash,
        now()
      ];
    }
  }

};