// services/excel/excelValidationService.js

const axios = require("axios");
const { getGraphToken } = require("./excelGraphService");

async function validateExcelAccess(excelUser, fileId) {
  try {
    const token = await getGraphToken(excelUser);

    const res = await axios.get(
      `https://graph.microsoft.com/v1.0/me/drive/items/${fileId}`,
      {
        headers: {
          Authorization: `Bearer ${token}`
        }
      }
    );

    if (!res.data || !res.data.id) {
      throw new Error("File not accessible");
    }

    const fileName = res.data.name || "";
    if (!fileName.toLowerCase().endsWith(".xlsx")) {
      throw new Error("Selected file is not an Excel file");
    }

    return {
      valid: true,
      fileId: res.data.id,
      fileName
    };
  } catch (err) {
    return {
      valid: false,
      error:
        err.code === "EXCEL_CONNECTION_NOT_FOUND"
          ? "Excel account is not authenticated yet"
          : "Excel user does not have access to this file"
    };
  }
}

module.exports = {
  validateExcelAccess
};