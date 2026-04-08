const express = require("express");
const router = express.Router();

/*
========================================
TEMP PLACEHOLDER
========================================
*/
router.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Dataset routes working"
  });
});

module.exports = router;