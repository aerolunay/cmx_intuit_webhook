const express = require("express");
const { queryQuickBooks } = require("../services/qboApiService");

const router = express.Router();

router.get("/qbo/company/:realmId/customers", async (req, res) => {
  try {

    const { realmId } = req.params;

    const data = await queryQuickBooks(
      realmId,
      "SELECT * FROM Customer MAXRESULTS 10"
    );

    res.json(data);

  } catch (error) {

    console.error("QBO query error:", error.response?.data || error.message);

    res.status(500).json({ error: "Failed to fetch customers" });
  }
});

module.exports = router;