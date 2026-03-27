const express = require("express");
const router = express.Router();

const { onboardClient } = require("../../services/saas/onboardingService");

/*
========================================
START ONBOARDING
========================================
*/
router.post("/start", async (req, res) => {
  try {

    const { realmId, datasets } = req.body;

    if (!realmId || !datasets?.length) {
      return res.status(400).json({
        success: false,
        error: "realmId and datasets are required"
      });
    }

    await onboardClient({
      realmId,
      datasets
    });

    return res.json({
      success: true,
      message: "Client onboarded successfully"
    });

  } catch (err) {
    console.error("Onboarding error:", err);

    return res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

module.exports = router;