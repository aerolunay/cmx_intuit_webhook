const express = require("express");
const router = express.Router();


router.get("/graph-token", async (req, res) => {
  try {

    const token = await getGraphToken();

    res.json({
      success: true,
      token
    });

  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

module.exports = router;