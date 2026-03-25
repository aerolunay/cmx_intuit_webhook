// routes/excelAuthRoutes.js

const express = require("express");
const qs = require("qs");
const axios = require("axios");
const pool = require("../config/db");
const {
  saveExcelTokens
} = require("../services/excel/excelGraphService");

const router = express.Router();

function getFrontendUrl() {
  return process.env.FRONTEND_BASE_URL || process.env.APP_BASE_URL || "http://localhost:3000";
}

router.get("/excel", async (req, res) => {
  try {
    const { realmId, excelUser, fileId, state } = req.query;

    if (!realmId || !excelUser || !fileId || !state) {
      return res.status(400).send("Missing realmId, excelUser, fileId, or state");
    }

    req.session = req.session || {};
    req.session.excelOAuthState = state;
    req.session.pendingExcelConfig = {
      realmId: String(realmId),
      excelUser: String(excelUser).trim().toLowerCase(),
      fileId: String(fileId).trim()
    };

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

    return res.redirect(authUrl);
  } catch (error) {
    console.error("Excel OAuth start error:", error.message);
    return res.status(500).send("Unable to start Microsoft authentication");
  }
});

router.get("/excel/callback", async (req, res) => {
  try {
    const { code, error, error_description, state } = req.query;

    if (error) {
      return res.redirect(`${getFrontendUrl()}/?excel_error=${encodeURIComponent(error_description || error)}`);
    }

    if (!code) {
      return res.redirect(`${getFrontendUrl()}/?excel_error=missing_code`);
    }

    if (!req.session || state !== req.session.excelOAuthState) {
      return res.redirect(`${getFrontendUrl()}/?excel_error=invalid_state`);
    }

    const pending = req.session.pendingExcelConfig;
    if (!pending?.realmId || !pending?.excelUser || !pending?.fileId) {
      return res.redirect(`${getFrontendUrl()}/?excel_error=missing_pending_config`);
    }

    // Exchange code for token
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

    const tokenData = tokenResponse.data;

    // Get actual signed-in Microsoft user
    const userResponse = await axios.get("https://graph.microsoft.com/v1.0/me", {
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`
      }
    });

    const signedInUser = String(
      userResponse.data.mail ||
      userResponse.data.userPrincipalName ||
      ""
    ).trim().toLowerCase();

    if (!signedInUser) {
      return res.redirect(`${getFrontendUrl()}/?excel_error=unable_to_resolve_user`);
    }

    // Make sure signed-in Microsoft user matches intended excelUser
    if (signedInUser !== pending.excelUser) {
      return res.redirect(
        `${getFrontendUrl()}/?excel_error=user_mismatch&expected=${encodeURIComponent(pending.excelUser)}&actual=${encodeURIComponent(signedInUser)}`
      );
    }

    // Save tokens
    await saveExcelTokens(signedInUser, tokenData);

    // Validate file access
    const fileResponse = await axios.get(
      `https://graph.microsoft.com/v1.0/me/drive/items/${pending.fileId}`,
      {
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`
        }
      }
    );

    if (!fileResponse.data?.id) {
      return res.redirect(`${getFrontendUrl()}/?excel_error=file_not_accessible`);
    }

    const fileName = fileResponse.data.name || "";
    if (!fileName.toLowerCase().endsWith(".xlsx")) {
      return res.redirect(`${getFrontendUrl()}/?excel_error=not_excel_file`);
    }

    // Save mapping
    await pool.execute(
      `
      INSERT INTO qb_excel_connections
      (
        realm_id,
        excel_user,
        file_id,
        file_name,
        updated_at
      )
      VALUES (?, ?, ?, ?, NOW())
      ON DUPLICATE KEY UPDATE
        excel_user = VALUES(excel_user),
        file_id = VALUES(file_id),
        file_name = VALUES(file_name),
        updated_at = NOW()
      `,
      [pending.realmId, signedInUser, pending.fileId, fileName]
    );

    // clean up
    delete req.session.excelOAuthState;
    delete req.session.pendingExcelConfig;

    return res.redirect(
      `${getFrontendUrl()}/?realmId=${encodeURIComponent(pending.realmId)}&excelConnected=true&excelUser=${encodeURIComponent(signedInUser)}&fileId=${encodeURIComponent(pending.fileId)}&fileName=${encodeURIComponent(fileName)}`
    );
  } catch (error) {
    const err = error.response?.data || error.message;
    console.error("Excel OAuth callback error:", err);

    return res.redirect(
      `${getFrontendUrl()}/?excel_error=${encodeURIComponent(
        typeof err === "string" ? err : JSON.stringify(err)
      )}`
    );
  }
});

module.exports = router;