// routes/saas/progressRoutes.js

const express = require("express");
const router = express.Router();

const { getProgress } = require("../../services/sync/syncProgressStore");

/*
========================================
GET PROGRESS
========================================
*/
router.get("/:realmId", (req, res) => {
  try {
    const { realmId } = req.params;

    if (!realmId) {
      return res.status(400).json({
        status: "error",
        message: "Missing realmId",
      });
    }

    const progress = getProgress(realmId);

    /*
    ========================================
    NO ACTIVE PROGRESS
    ========================================
    */
    if (!progress) {
      return res.json({
        status: "idle",
        percent: 0,
        error: null,
        currentDataset: null,
        datasets: [],
        startedAt: null,
        completedAt: null,
      });
    }

    /*
    ========================================
    DEBUG (OPTIONAL - REMOVE LATER)
    ========================================
    */
    console.log("📡 Progress API:", {
      realmId,
      status: progress.status,
      percent: progress.percent,
      currentDataset: progress.currentDataset,
    });

    /*
    ========================================
    RETURN CLEAN RESPONSE
    ========================================
    */
    return res.json({
      status: progress.status,
      percent: progress.percent ?? 0,
      error: progress.error || null,
      currentDataset: progress.currentDataset || null,
      startedAt: progress.startedAt || null,
      completedAt: progress.completedAt || null,
      datasets: (progress.datasets || []).map((d) => ({
        name: d.name,
        status: d.status,
        error: d.error || null,
        startedAt: d.startedAt || null,
        completedAt: d.completedAt || null,
      })),
    });

  } catch (err) {
    console.error("❌ Progress route error:", err.message);

    return res.status(500).json({
      status: "error",
      percent: 0,
      error: "Failed to retrieve progress",
      currentDataset: null,
      datasets: [],
    });
  }
});

module.exports = router;