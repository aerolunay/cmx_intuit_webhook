// routes/excelAuthRoutes.js

const express = require("express");
const crypto = require("crypto");
const qs = require("qs");
const axios = require("axios");
const pool = require("../config/db");

const router = express.Router();


/*
----------------------------------------
START MICROSOFT EXCEL AUTH
----------------------------------------
*/
router.get("/excel", (req, res) => {

  try {

    const state = crypto.randomBytes(16).toString("hex");

    const params = qs.stringify({
      client_id: process.env.GRAPH_CLIENT_ID,
      response_type: "code",
      redirect_uri: process.env.GRAPH_REDIRECT_URI,
      response_mode: "query",
      scope: "offline_access User.Read Files.ReadWrite",
      state
    });

    const authUrl =
      `https://login.microsoftonline.com/${process.env.GRAPH_TENANT_ID}/oauth2/v2.0/authorize?${params}`;

    console.log("Redirecting to Microsoft login:");
    console.log(authUrl);

    res.redirect(authUrl);

  } catch (error) {

    console.error("Excel OAuth start error:", error.message);

    res.status(500).send("Unable to start Microsoft authentication");

  }

});


/*
----------------------------------------
MICROSOFT CALLBACK
----------------------------------------
*/
router.get("/excel/callback", async (req, res) => {

  try {

    const { code, error, error_description } = req.query;

    if (error) {
      console.error("Microsoft OAuth error:", error_description);
      return res.status(400).send(error_description);
    }

    if (!code) {
      return res.status(400).send("Missing authorization code");
    }

    console.log("Microsoft OAuth callback received");

    /*
    ----------------------------------------
    EXCHANGE CODE FOR TOKEN
    ----------------------------------------
    */

    const tokenResponse = await axios.post(
      `https://login.microsoftonline.com/${process.env.GRAPH_TENANT_ID}/oauth2/v2.0/token`,
      qs.stringify({
        client_id: process.env.GRAPH_CLIENT_ID,
        client_secret: process.env.GRAPH_CLIENT_SECRET,
        grant_type: "authorization_code",
        code,
        redirect_uri: process.env.GRAPH_REDIRECT_URI,
        scope: "offline_access User.Read Files.ReadWrite"
      }),
      {
        headers: {
          "Content-Type": "application/x-www-form-urlencoded"
        }
      }
    );

    const t = tokenResponse.data;

    /*
    ----------------------------------------
    GET MICROSOFT USER
    ----------------------------------------
    */

    const userResponse = await axios.get(
      "https://graph.microsoft.com/v1.0/me",
      {
        headers: {
          Authorization: `Bearer ${t.access_token}`
        }
      }
    );

    const user = userResponse.data;

    const excelUser = user.userPrincipalName;

    console.log("Microsoft user connected:", excelUser);


    /*
    ----------------------------------------
    FIND EXCEL FILE
    ----------------------------------------
    */

    // optional file name search
    const searchName = req.query.file || "QBO-Sync";

    const fileSearch = await axios.get(
      `https://graph.microsoft.com/v1.0/me/drive/root/search(q='${searchName}')`,
      {
        headers: {
          Authorization: `Bearer ${t.access_token}`
        }
      }
    );

    let excelFileId = null;
    let fileName = null;

    if (fileSearch.data.value.length) {

      const file = fileSearch.data.value[0];

      excelFileId = file.id;
      fileName = file.name;

      console.log("Excel file found:", fileName);
      console.log("Excel file ID:", excelFileId);

    } else {

      console.log("No Excel file found with name:", searchName);

    }


    /*
    ----------------------------------------
    STORE TOKENS
    ----------------------------------------
    */

    await pool.execute(
      `
      INSERT INTO excel_connections
      (
        user_email,
        access_token,
        refresh_token,
        expires_in,
        scope,
        updated_at
      )
      VALUES (?, ?, ?, ?, ?, NOW())
      ON DUPLICATE KEY UPDATE
        access_token = VALUES(access_token),
        refresh_token = VALUES(refresh_token),
        expires_in = VALUES(expires_in),
        scope = VALUES(scope),
        updated_at = NOW()
      `,
      [
        excelUser,
        t.access_token,
        t.refresh_token,
        t.expires_in || null,
        t.scope || null
      ]
    );


    /*
    ----------------------------------------
    RESPONSE
    ----------------------------------------
    */

    res.json({
    message: "Excel connected successfully",
    excelUser: user.userPrincipalName,
    excelFileId: process.env.EXCEL_FILE_ID
    });

  } catch (error) {

    const err = error.response?.data || error.message;

    console.error("Excel OAuth error:", err);

    res.status(500).send(`
      <h2>Microsoft Authorization Failed</h2>
      <pre>${JSON.stringify(err, null, 2)}</pre>
    `);

  }

});


module.exports = router;