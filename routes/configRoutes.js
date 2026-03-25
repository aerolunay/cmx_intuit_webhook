// routes/configRoutes.js

const express = require("express");
const crypto = require("crypto");
const pool = require("../config/db");
const { validateExcelAccess } = require("../services/excel/excelValidationService");
const { getStoredExcelConnection } = require("../services/excel/excelGraphService");
const { handleExcelAuthError } = require("../utils/excelAuthHandler");

const router = express.Router();

function getBackendBaseUrl(req) {
  return process.env.APP_BASE_URL || `${req.protocol}://${req.get("host")}`;
}

router.post("/save-config", async (req, res) => {
  try {
    const { excelUser, fileId, realmId } = req.body;

    if (!excelUser || !fileId || !realmId) {
      return res.status(400).json({
        success: false,
        error: "excelUser, fileId, and realmId are required"
      });
    }

    // 1) Check if Excel OAuth already exists for this email
    const existingExcelConn = await getStoredExcelConnection(excelUser);

    // 2) If no Excel OAuth yet, tell frontend to redirect to Microsoft auth
    if (!existingExcelConn) {
      const state = crypto.randomBytes(16).toString("hex");

      req.session = req.session || {};
      req.session.excelOAuthState = state;
      req.session.pendingExcelConfig = {
        realmId: String(realmId),
        excelUser: String(excelUser).trim().toLowerCase(),
        fileId: String(fileId).trim()
      };

      const authUrl =
        `${getBackendBaseUrl(req)}/auth/excel` +
        `?state=${encodeURIComponent(state)}` +
        `&realmId=${encodeURIComponent(realmId)}` +
        `&excelUser=${encodeURIComponent(excelUser)}` +
        `&fileId=${encodeURIComponent(fileId)}`;

      return res.json({
        success: true,
        requiresExcelAuth: true,
        authUrl,
        message: "Excel account needs Microsoft authentication first"
      });
    }

    // 3) Existing Excel auth: validate access immediately
    const validation = await validateExcelAccess(excelUser, fileId);

    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        error: validation.error
      });
    }

    // 4) Save mapping + ACTIVATE
    await pool.execute(
      `
      INSERT INTO qb_excel_connections
      (
        realm_id,
        excel_user,
        file_id,
        file_name,
        is_active,
        updated_at
      )
      VALUES (?, ?, ?, ?, 1, NOW())
      ON DUPLICATE KEY UPDATE
        excel_user = VALUES(excel_user),
        file_id = VALUES(file_id),
        file_name = VALUES(file_name),
        is_active = 1,
        updated_at = NOW()
      `,
      [realmId, excelUser, validation.fileId, validation.fileName]
    );

    return res.json({
      success: true,
      requiresExcelAuth: false,
      message: "Configuration saved successfully",
      fileName: validation.fileName
    });
  } catch (err) {
    console.error("Save config error:", err);

    const handled = handleExcelAuthError(req, res, err);
    if (handled) return;

    res.status(500).json({
      success: false,
      error: "Server error while saving configuration"
    });
  }
});

module.exports = router;