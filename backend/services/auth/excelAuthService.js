const axios = require("axios");
const qs = require("qs");
const jwt = require("jsonwebtoken");
const pool = require("../core/db");

/*
========================================
CONSTANTS
========================================
*/
const GRAPH_BASE = "https://graph.microsoft.com/v1.0";
const AUTH_BASE = "https://login.microsoftonline.com/common";

/*
========================================
HELPERS
========================================
*/

/*
----------------------------------------
BUILD AUTH URL
----------------------------------------
*/
function getMicrosoftAuthorizeUrl({ state }) {
  const query = qs.stringify({
    client_id: process.env.GRAPH_CLIENT_ID,
    response_type: "code",
    redirect_uri: process.env.GRAPH_REDIRECT_URI,
    response_mode: "query",
    scope: "openid profile email offline_access User.Read Files.ReadWrite",
    state
  });

  return `${AUTH_BASE}/oauth2/v2.0/authorize?${query}`;
}

/*
----------------------------------------
EXCHANGE CODE → TOKEN
----------------------------------------
*/
async function exchangeCodeForToken(code) {
  const response = await axios.post(
    `${AUTH_BASE}/oauth2/v2.0/token`,
    qs.stringify({
      client_id: process.env.GRAPH_CLIENT_ID,
      client_secret: process.env.GRAPH_CLIENT_SECRET,
      grant_type: "authorization_code",
      code,
      redirect_uri: process.env.GRAPH_REDIRECT_URI,
      scope: "openid profile email offline_access User.Read Files.ReadWrite"
    }),
    {
      headers: {
        "Content-Type": "application/x-www-form-urlencoded"
      },
      timeout: 20000
    }
  );

  return response.data;
}

/*
----------------------------------------
DECODE ID TOKEN
----------------------------------------
*/
function extractIdentityFromIdToken(idToken) {
  const decoded = jwt.decode(idToken);

  if (!decoded) {
    throw new Error("Unable to decode Microsoft id_token");
  }

  return {
    tenantId: decoded.tid,
    userObjectId: decoded.oid,
    userEmail:
      decoded.preferred_username ||
      decoded.upn ||
      decoded.email ||
      ""
  };
}

/*
----------------------------------------
GET PROFILE (FALLBACK)
----------------------------------------
*/
async function getMicrosoftProfile(accessToken) {
  const response = await axios.get(`${GRAPH_BASE}/me`, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    },
    timeout: 20000
  });

  return response.data;
}

/*
----------------------------------------
🔥 RESOLVE EXCEL LINK → FILE INFO
----------------------------------------
*/
async function resolveExcelLink(excelLink, accessToken) {
  const encoded = Buffer.from(excelLink)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

  const shareId = `u!${encoded}`;

  const res = await axios.get(
    `${GRAPH_BASE}/shares/${shareId}/driveItem`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`
      }
    }
  );

  return {
    fileId: res.data.id,
    driveId: res.data.parentReference.driveId,
    fileName: res.data.name,
    webUrl: res.data.webUrl
  };
}

/*
----------------------------------------
🔥 SAVE / UPDATE CONNECTION (MULTI-TENANT)
----------------------------------------
*/
async function upsertMicrosoftConnection({
  realmId,
  excelUser,
  tenantId,
  userObjectId,
  userEmail,
  tokenData,
  fileInfo
}) {
  await pool.execute(
    `
    INSERT INTO qb_excel_connections
    (
      realm_id,
      excel_user,
      tenant_id,
      user_object_id,
      user_email,
      file_id,
      drive_id,
      file_name,
      file_web_url,
      access_token,
      refresh_token,
      expires_in,
      scope,
      created_at,
      updated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
    ON DUPLICATE KEY UPDATE
      user_email = VALUES(user_email),
      file_id = VALUES(file_id),
      drive_id = VALUES(drive_id),
      file_name = VALUES(file_name),
      file_web_url = VALUES(file_web_url),
      access_token = VALUES(access_token),
      refresh_token = VALUES(refresh_token),
      expires_in = VALUES(expires_in),
      scope = VALUES(scope),
      updated_at = NOW()
    `,
    [
      realmId,
      excelUser,
      tenantId,
      userObjectId,
      userEmail,
      fileInfo.fileId,
      fileInfo.driveId,
      fileInfo.fileName,
      fileInfo.webUrl,
      tokenData.access_token || null,
      tokenData.refresh_token || null,
      tokenData.expires_in || null,
      tokenData.scope || null
    ]
  );
}

/*
========================================
PUBLIC API
========================================
*/

/*
----------------------------------------
START AUTH
----------------------------------------
*/
function buildMicrosoftAuthStart(req) {
  const state = `${Date.now()}_${Math.random().toString(36).slice(2)}`;

  req.session.microsoftOAuthState = state;

  return getMicrosoftAuthorizeUrl({ state });
}

/*
----------------------------------------
🔥 HANDLE CALLBACK (FULL MULTI-TENANT FLOW)
----------------------------------------
*/
async function handleMicrosoftAuthCallback({ code, context }) {

  const tokenData = await exchangeCodeForToken(code);

  let identity;

  if (tokenData.id_token) {
    identity = extractIdentityFromIdToken(tokenData.id_token);
  } else {
    const profile = await getMicrosoftProfile(tokenData.access_token);

    identity = {
      tenantId: "unknown",
      userObjectId: profile.id,
      userEmail: profile.mail || profile.userPrincipalName || ""
    };
  }

  if (!identity.tenantId || !identity.userObjectId) {
    throw new Error("Invalid Microsoft identity");
  }

  /*
  ========================================
  🔥 RESOLVE FILE
  ========================================
  */
  const fileInfo = await resolveExcelLink(
    context.excelLink,
    tokenData.access_token
  );

  /*
  ========================================
  🔥 SAVE CONNECTION
  ========================================
  */
  await upsertMicrosoftConnection({
    realmId: context.realmId,
    excelUser: identity.userEmail,
    tenantId: identity.tenantId,
    userObjectId: identity.userObjectId,
    userEmail: identity.userEmail,
    tokenData,
    fileInfo
  });

  return {
    tenantId: identity.tenantId,
    userObjectId: identity.userObjectId,
    userEmail: identity.userEmail,
    file: fileInfo
  };
}

module.exports = {
  buildMicrosoftAuthStart,
  handleMicrosoftAuthCallback
};