// test/excelTest.js

const express = require("express");
const axios = require("axios");

const { getGraphToken } = require("../services/excel/excelGraphService");

const router = express.Router();

const FILE_ID = process.env.EXCEL_FILE_ID;


/*
--------------------------------
TEST 1
Verify Microsoft token
--------------------------------
*/
router.get("/excel/token", async (req, res) => {

  try {

    const token = await getGraphToken();

    res.json({
      message: "Graph token retrieved",
      preview: token.substring(0, 40) + "..."
    });

  } catch (error) {

    console.error(error);

    res.status(500).json({
      error: error.message
    });

  }

});


/*
--------------------------------
TEST 2
List OneDrive files
--------------------------------
*/
router.get("/excel/files", async (req, res) => {

  try {

    const token = await getGraphToken();

    const response = await axios.get(
      "https://graph.microsoft.com/v1.0/me/drive/root/children",
      {
        headers: {
          Authorization: `Bearer ${token}`
        }
      }
    );

    res.json(response.data);

  } catch (error) {

    console.error("Graph files error:", error.response?.data || error.message);

    res.status(500).json({
      error: error.response?.data || error.message
    });

  }

});


/*
--------------------------------
TEST 3
List Excel tables
--------------------------------
*/
router.get("/excel/tables", async (req, res) => {

  try {

    const token = await getGraphToken();

    const response = await axios.get(
      `https://graph.microsoft.com/v1.0/me/drive/items/${FILE_ID}/workbook/tables`,
      {
        headers: {
          Authorization: `Bearer ${token}`
        }
      }
    );

    res.json(response.data);

  } catch (error) {

    console.error("Graph tables error:", error.response?.data || error.message);

    res.status(500).json({
      error: error.response?.data || error.message
    });

  }

});


/*
--------------------------------
TEST 4
Write rows to Excel table
--------------------------------
*/
router.get("/excel/write", async (req, res) => {

  try {

    const token = await getGraphToken();

    const response = await axios.post(
      `https://graph.microsoft.com/v1.0/me/drive/items/${FILE_ID}/workbook/tables/Customers/rows/add`,
      {
        values: [
          [
            "CUST-001",
            "John Doe",
            "john@email.com",
            "555-1234",
            120.50
          ]
        ]
      },
      {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json"
        }
      }
    );

    res.json({
      message: "Customer inserted successfully",
      data: response.data
    });

  } catch (error) {

    console.error("Excel write error:", error.response?.data || error.message);

    res.status(500).json({
      error: error.response?.data || error.message
    });

  }

});


/*
--------------------------------
TEST 5
Read table rows
--------------------------------
*/
router.get("/excel/customers", async (req, res) => {

  try {

    const token = await getGraphToken();

    const response = await axios.get(
      `https://graph.microsoft.com/v1.0/me/drive/items/${FILE_ID}/workbook/tables/Customers/rows`,
      {
        headers: {
          Authorization: `Bearer ${token}`
        }
      }
    );

    res.json(response.data);

  } catch (error) {

    console.error("Excel read error:", error.response?.data || error.message);

    res.status(500).json({
      error: error.response?.data || error.message
    });

  }

});


module.exports = router;