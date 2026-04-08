const express = require("express");
const router = express.Router();

const { runSync } = require("../../services/sync/bidirectionalSyncEngine");

/*
========================================
RUN SYNC
========================================
*/
router.post("/run", async (req, res) => {
  try {

    const { realmId, fileId, datasets } = req.body;

    await runSync({ realmId, fileId, datasets });

    res.json({
      success: true,
      message: "Sync completed"
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

module.exports = router;