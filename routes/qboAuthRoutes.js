// //routes/qboAuthRoutes.js

// const express = require("express");
// const crypto = require("crypto");
// const qs = require("qs");
// const axios = require("axios");
// const pool = require("../config/db");

// const router = express.Router();

// /*
// ----------------------------------------
// START QUICKBOOKS AUTH
// ----------------------------------------
// */
// router.get("/qbo", (req, res) => {
//   try {

//     const state = crypto.randomBytes(16).toString("hex");

//     // store state in session for CSRF protection
//     // req.session = req.session || {};
//     req.session.qboOAuthState = state;

//     const authUrl =
//       `${process.env.QBO_AUTH_BASE}?` +
//       qs.stringify({
//         client_id: process.env.QBO_CLIENT_ID,
//         response_type: "code",
//         scope: process.env.QBO_SCOPE,
//         redirect_uri: process.env.QBO_REDIRECT_URI,
//         state,
//       });

//     console.log("Redirecting to QuickBooks authorization...");

//     res.redirect(authUrl);

//   } catch (error) {

//     console.error("QBO auth start error:", error.message);

//     res.status(500).send("Unable to start QuickBooks authorization");

//   }
// });


// /*
// ----------------------------------------
// QUICKBOOKS CALLBACK
// ----------------------------------------
// */
// router.get("/qbo/callback", async (req, res) => {

//   try {

//     const { code, realmId, state } = req.query;

//     if (!code || !realmId) {
//       return res.status(400).send("Missing code or realmId");
//     }

//     // CSRF protection
//     if (!req.session || state !== req.session.qboOAuthState) {
//       return res.status(400).send("Invalid OAuth state");
//     }

//     const realmIdStr = String(realmId);

//     console.log("QBO OAuth callback received");
//     console.log("Realm ID:", realmIdStr);

//     const basicAuth = Buffer.from(
//       `${process.env.QBO_CLIENT_ID}:${process.env.QBO_CLIENT_SECRET}`
//     ).toString("base64");

//     /*
//     ----------------------------------------
//     EXCHANGE AUTH CODE FOR TOKENS
//     ----------------------------------------
//     */
//     const tokenResponse = await axios.post(
//       process.env.QBO_TOKEN_URL,
//       qs.stringify({
//         grant_type: "authorization_code",
//         code,
//         redirect_uri: process.env.QBO_REDIRECT_URI,
//       }),
//       {
//         headers: {
//           Authorization: `Basic ${basicAuth}`,
//           "Content-Type": "application/x-www-form-urlencoded",
//           Accept: "application/json",
//         },
//       }
//     );

//     const t = tokenResponse.data;

//     /*
//     ----------------------------------------
//     STORE TOKENS
//     ----------------------------------------
//     */
//     await pool.execute(
//       `
//       INSERT INTO qbo_connections
//       (
//         realm_id,
//         access_token,
//         refresh_token,
//         token_type,
//         expires_in,
//         refresh_token_expires_in,
//         scope,
//         updated_at
//       )
//       VALUES (?, ?, ?, ?, ?, ?, ?, NOW())
//       ON DUPLICATE KEY UPDATE
//         access_token = VALUES(access_token),
//         refresh_token = VALUES(refresh_token),
//         token_type = VALUES(token_type),
//         expires_in = VALUES(expires_in),
//         refresh_token_expires_in = VALUES(refresh_token_expires_in),
//         scope = VALUES(scope),
//         updated_at = NOW()
//       `,
//       [
//         realmIdStr,
//         t.access_token,
//         t.refresh_token,
//         t.token_type || null,
//         t.expires_in || null,
//         t.x_refresh_token_expires_in || null,
//         t.scope || null,
//       ]
//     );

//     console.log("QuickBooks connection saved for realm:", realmIdStr);

//     /*
//     ----------------------------------------
//     SUCCESS RESPONSE
//     ----------------------------------------
//     */

//     res.send(`
//       <h2>QuickBooks Connected Successfully</h2>
//       <p>Your QuickBooks account has been securely connected.</p>
//       <p>You may now close this window.</p>
//     `);

//   } catch (error) {

//     const err = error.response?.data || error.message;

//     console.error("QBO callback error:", err);

//     res.status(500).send(`
//       <h2>QuickBooks Authorization Failed</h2>
//       <p>Please try connecting again.</p>
//     `);

//   }

// });

// module.exports = router;



// routes/qboAuthRoutes.js

const express = require("express");
const crypto = require("crypto");
const qs = require("qs");
const axios = require("axios");
const pool = require("../config/db");

const router = express.Router();

/*
----------------------------------------
HELPER: FRONTEND URL
----------------------------------------
*/
const getFrontendUrl = () => {
  return process.env.APP_BASE_URL || "http://localhost:5015";
};


/*
----------------------------------------
START QUICKBOOKS AUTH
----------------------------------------
*/
router.get("/qbo", (req, res) => {
  try {
    const state = crypto.randomBytes(16).toString("hex");

    // ensure session exists
    req.session = req.session || {};
    req.session.qboOAuthState = state;

    const authUrl =
      `${process.env.QBO_AUTH_BASE}?` +
      qs.stringify({
        client_id: process.env.QBO_CLIENT_ID,
        response_type: "code",
        scope: process.env.QBO_SCOPE,
        redirect_uri: process.env.QBO_REDIRECT_URI,
        state,
      });

    console.log("Redirecting to QuickBooks authorization...");

    return res.redirect(authUrl);

  } catch (error) {
    console.error("QBO auth start error:", error.message);
    return res.status(500).send("Unable to start QuickBooks authorization");
  }
});


/*
----------------------------------------
QUICKBOOKS CALLBACK
----------------------------------------
*/
router.get("/qbo/callback", async (req, res) => {
  try {
    const { code, realmId, state } = req.query;

    if (!code || !realmId) {
      return res.redirect(`${getFrontendUrl()}/?error=missing_params`);
    }

    // CSRF protection
    if (!req.session || state !== req.session.qboOAuthState) {
      return res.redirect(`${getFrontendUrl()}/?error=invalid_state`);
    }

    const realmIdStr = String(realmId);

    console.log("QBO OAuth callback received");
    console.log("Realm ID:", realmIdStr);

    const basicAuth = Buffer.from(
      `${process.env.QBO_CLIENT_ID}:${process.env.QBO_CLIENT_SECRET}`
    ).toString("base64");

    /*
    ----------------------------------------
    EXCHANGE AUTH CODE FOR TOKENS
    ----------------------------------------
    */
    const tokenResponse = await axios.post(
      process.env.QBO_TOKEN_URL,
      qs.stringify({
        grant_type: "authorization_code",
        code,
        redirect_uri: process.env.QBO_REDIRECT_URI,
      }),
      {
        headers: {
          Authorization: `Basic ${basicAuth}`,
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
        },
      }
    );

    const t = tokenResponse.data;

    /*
    ----------------------------------------
    STORE TOKENS
    ----------------------------------------
    */
    await pool.execute(
      `
      INSERT INTO qbo_connections
      (
        realm_id,
        access_token,
        refresh_token,
        token_type,
        expires_in,
        refresh_token_expires_in,
        scope,
        updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, NOW())
      ON DUPLICATE KEY UPDATE
        access_token = VALUES(access_token),
        refresh_token = VALUES(refresh_token),
        token_type = VALUES(token_type),
        expires_in = VALUES(expires_in),
        refresh_token_expires_in = VALUES(refresh_token_expires_in),
        scope = VALUES(scope),
        updated_at = NOW()
      `,
      [
        realmIdStr,
        t.access_token,
        t.refresh_token,
        t.token_type || null,
        t.expires_in || null,
        t.x_refresh_token_expires_in || null,
        t.scope || null,
      ]
    );

    console.log("QuickBooks connection saved for realm:", realmIdStr);

    /*
    ----------------------------------------
    REDIRECT BACK TO UI
    ----------------------------------------
    */
    const redirectUrl = `${getFrontendUrl()}/?realmId=${realmIdStr}&connected=true`;

    return res.redirect(redirectUrl);

  } catch (error) {
    const err = error.response?.data || error.message;

    console.error("QBO callback error:", err);

    return res.redirect(`${getFrontendUrl()}/?error=auth_failed`);
  }
});

module.exports = router;