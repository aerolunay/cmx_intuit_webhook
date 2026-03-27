const express = require("express");
const router = express.Router();

const { onboardClient } = require("../../services/saas/onboardingService");
const { runSync } = require("../../services/sync/bidirectionalSyncEngine");

router.post("/start", async (req, res) => {
  try {
    const { realmId, datasets } = req.body;

    if (!realmId || !datasets?.length) {
      return res.status(400).json({ error: "Missing parameters" });
    }

    /*
    RUN ASYNC
    */
    setImmediate(async () => {
      try {
        await onboardClient({ realmId, datasets });
        await runSync({ realmId, datasets });
      } catch (err) {
        console.error("❌ Background sync failed:", err.message);
      }
    });

    res.json({ success: true });

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;