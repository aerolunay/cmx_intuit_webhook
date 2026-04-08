// backend/routes/saas/syncStartRoutes.js

const express = require("express");
const router = express.Router();

const { onboardClient } = require("../../services/saas/onboardingService");
const { runSync } = require("../../services/sync/bidirectionalSyncEngine");

const {
  initProgress,
  setStatus
} = require("../../services/sync/syncProgressStore");

/*
========================================
START SYNC
========================================
*/
router.post("/start", async (req, res) => {
  try {
    const { realmId, datasets } = req.body;

    if (!realmId || !datasets?.length) {
      return res.status(400).json({ error: "Missing parameters" });
    }

    console.log("🚀 Sync START requested:", realmId);

    /*
    ========================================
    🔥 INIT PROGRESS IMMEDIATELY
    ========================================
    */
    initProgress(realmId, datasets);
    setStatus(realmId, "running");

    /*
    ========================================
    🔥 RUN IN BACKGROUND
    ========================================
    */
    setImmediate(async () => {
      try {
        console.log("🟢 Background sync started:", realmId);

        await onboardClient({ realmId, datasets });
        await runSync({ realmId, datasets });

        console.log("🎉 Background sync completed:", realmId);

      } catch (err) {
        console.error("❌ Background sync failed:", err.message);
        setStatus(realmId, "failed", err.message);
      }
    });

    /*
    ========================================
    RESPONSE
    ========================================
    */
    res.json({
      success: true,
      status: "started"
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;