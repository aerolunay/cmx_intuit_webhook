function buildAuthUrl(req, mapping = {}) {
  const base = process.env.APP_BASE_URL || `${req.protocol}://${req.get("host")}`;

  return `${base}/auth/excel` +
    `?realmId=${encodeURIComponent(mapping.realm_id || "")}` +
    `&excelUser=${encodeURIComponent(mapping.excel_user || "")}` +
    `&fileId=${encodeURIComponent(mapping.file_id || "")}`;
}

function handleExcelAuthError(req, res, err, mapping = null) {
  const codes = [
    "EXCEL_CONNECTION_NOT_FOUND",
    "EXCEL_REFRESH_TOKEN_MISSING",
    "EXCEL_TOKEN_REFRESH_FAILED"
  ];

  if (codes.includes(err.code)) {
    return res.status(401).json({
      success: false,
      requiresExcelAuth: true,
      authUrl: mapping ? buildAuthUrl(req, mapping) : null,
      message: "Excel authentication required. Please reconnect.",
      errorCode: err.code
    });
  }

  return false;
}

module.exports = {
  handleExcelAuthError
};