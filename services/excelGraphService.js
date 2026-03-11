    const axios = require("axios");

async function appendCustomerToExcel(customer) {

  const excelEndpoint =
    "https://graph.microsoft.com/v1.0/me/drive/items/YOUR_FILE_ID/workbook/tables/Customers/rows/add";

  const row = [
    customer.Id,
    customer.DisplayName,
    customer.PrimaryEmailAddr?.Address || "",
    customer.PrimaryPhone?.FreeFormNumber || "",
    customer.Balance
  ];

  await axios.post(
    excelEndpoint,
    {
      values: [row]
    },
    {
      headers: {
        Authorization: `Bearer ${process.env.MS_ACCESS_TOKEN}`
      }
    }
  );

}

module.exports = {
  appendCustomerToExcel
};