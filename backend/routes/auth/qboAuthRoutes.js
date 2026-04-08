const express = require("express");
const router = express.Router();

const {
  getQboAuthUrl,
  handleQboCallback
} = require("../../services/auth/qboAuthService");

/*
========================================
START QBO AUTH
========================================
*/
router.get("/", (req, res) => {

  const state = Date.now().toString();

  const url = getQboAuthUrl({ state });

  return res.redirect(url);
});

/*
========================================
QBO CALLBACK
========================================
*/
router.get("/callback", async (req, res) => {
  try {

    const { code, realmId } = req.query;

    const result = await handleQboCallback({ code, realmId });

    console.log("✅ QBO connected:", result.realmId);

    /*
    ========================================
    🔥 REDIRECT TO ROOT (FIXED)
    ========================================
    */
    // return res.redirect(
    //   `${process.env.APP_BASE_URL}/?realmId=${result.realmId}&step=excel`
    // );

    return res.redirect(
      `${process.env.APP_BASE_URL}/sync-form?realmId=${result.realmId}`
    );


  } catch (err) {

    console.error("❌ QBO auth error:", err.message);

    return res.redirect(
      `${process.env.APP_BASE_URL}/?error=qbo_failed`
    );
  }
});

module.exports = router;