// routes/saas/progressRoutes.js

const express = require("express");
const router = express.Router();

const { getProgress } = require("../../services/sync/syncProgressStore");

router.get("/:realmId", (req, res) => {
  const { realmId } = req.params;

  const progress = getProgress(realmId);

  if (!progress) {
    return res.json({ status: "idle" });
  }

  res.json(progress);
});

module.exports = router;