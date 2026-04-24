const express = require("express");
const router = express.Router();

const {
  buildMicrosoftAuthStart,
  handleMicrosoftAuthCallback
} = require("../../services/auth/excelAuthService");

/*
========================================
START MICROSOFT AUTH
========================================
*/
router.get("/", (req, res) => {
  try {
    const { realmId, excelLink, datasets } = req.query;

    // 🔥 REMOVE excelUser REQUIREMENT
    if (!realmId || !excelLink) {
      return res.status(400).json({
        success: false,
        error: "Missing required parameters"
      });
    }

    let parsedDatasets = ["Customers"];

    try {
      if (datasets) {
        parsedDatasets = JSON.parse(datasets);
      }
    } catch {
      console.warn("⚠️ Failed to parse datasets, using default");
    }

    // 🔥 REMOVE excelUser FROM CONTEXT
    req.session.microsoftOAuthContext = {
      realmId,
      excelLink,
      datasets: parsedDatasets
    };

    const authUrl = buildMicrosoftAuthStart(req);

    return res.redirect(authUrl);

  } catch (error) {
    return res.status(500).send("Failed to start Microsoft authentication");
  }
});


/*
========================================
MICROSOFT CALLBACK
========================================
*/
router.get("/callback", async (req, res) => {
  try {
    const { code, error, error_description, state } = req.query;
    const context = req.session?.microsoftOAuthContext;

    if (error) {
      return res.redirect(
        `${process.env.APP_BASE_URL}/failed?message=${encodeURIComponent(error_description || error)}`
      );
    }

    if (!code || !context) {
      return res.redirect(
        `${process.env.APP_BASE_URL}/failed?message=Missing OAuth context`
      );
    }

    if (state !== req.session.microsoftOAuthState) {
      return res.redirect(
        `${process.env.APP_BASE_URL}/failed?message=Invalid OAuth state`
      );
    }

    const { realmId, datasets } = context;

    // 🔥 Microsoft identity will now be used internally
    await handleMicrosoftAuthCallback({ code, context });

    delete req.session.microsoftOAuthContext;
    delete req.session.microsoftOAuthState;

    /*
    🔥 REDIRECT BACK TO SYNC FORM
    */
    return res.redirect(
      `${process.env.APP_BASE_URL}/?syncStart=1&realmId=${realmId}&datasets=${encodeURIComponent(JSON.stringify(datasets))}`
    );

  } catch (err) {
    return res.redirect(
      `${process.env.APP_BASE_URL}/failed?message=${encodeURIComponent(err.message)}`
    );
  }
});

module.exports = router;