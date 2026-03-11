const express = require("express");
const crypto = require("crypto");
const qs = require("qs");
const axios = require("axios");
const pool = require("../config/db");

const router = express.Router();

router.get("/qbo", (req, res) => {
  const state = crypto.randomBytes(16).toString("hex");

  const authUrl =
    `${process.env.QBO_AUTH_BASE}?` +
    qs.stringify({
      client_id: process.env.QBO_CLIENT_ID,
      response_type: "code",
      scope: process.env.QBO_SCOPE,
      redirect_uri: process.env.QBO_REDIRECT_URI,
      state,
    });

  res.redirect(authUrl);
});

router.get("/qbo/callback", async (req, res) => {
  try {
    const { code, realmId } = req.query;

    if (!code || !realmId) {
      return res.status(400).send("Missing code or realmId");
    }

    const basicAuth = Buffer.from(
      `${process.env.QBO_CLIENT_ID}:${process.env.QBO_CLIENT_SECRET}`
    ).toString("base64");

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

    // 🔹 Fetch QuickBooks company info
    const companyResponse = await axios.get(
      `${process.env.QBO_API_BASE}/v3/company/${realmId}/companyinfo/${realmId}`,
      {
        headers: {
          Authorization: `Bearer ${t.access_token}`,
          Accept: "application/json"
        }
      }
    );

    const companyName =
      companyResponse.data.CompanyInfo?.CompanyName || "Unknown Company";

    await pool.execute(
      `
      INSERT INTO qbo_connections
      (client_name, realm_id, access_token, refresh_token, token_type, expires_in, refresh_token_expires_in, scope)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        client_name = VALUES(client_name),
        access_token = VALUES(access_token),
        refresh_token = VALUES(refresh_token),
        token_type = VALUES(token_type),
        expires_in = VALUES(expires_in),
        refresh_token_expires_in = VALUES(refresh_token_expires_in),
        scope = VALUES(scope)
      `,
      [
        companyName,
        realmId,
        t.access_token,
        t.refresh_token,
        t.token_type || null,
        t.expires_in || null,
        t.x_refresh_token_expires_in || null,
        t.scope || null,
      ]
    );

    res.send(`QBO connected successfully. realmId: ${realmId}`);
  } catch (error) {
    console.error("QBO callback error:", error.response?.data || error.message);
    res.status(500).send("QBO authorization failed");
  }
});

module.exports = router;