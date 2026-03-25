// routes/qboWebhookRoutes.js

const express = require("express");
const pool = require("../config/db");
const { queryQuickBooks } = require("../services/qbo/qboApiService");
const { writeRows } = require("../services/excel/excelBulkWriter");
const { getGraphToken } = require("../services/excel/excelGraphService");
const syncTables = require("../config/syncTables");
const { handleExcelAuthError } = require("../utils/excelAuthHandler");

const router = express.Router();

async function getMapping(realmId) {
  const [rows] = await pool.execute(
    `
    SELECT realm_id, excel_user, file_id
    FROM qb_excel_connections
    WHERE realm_id = ?
    LIMIT 1
    `,
    [realmId]
  );

  return rows[0] || null;
}

router.post("/webhook/qbo", async (req, res) => {
  try {
    const events = req.body?.eventNotifications || [];

    if (!events.length) {
      return res.status(200).send("No events");
    }

    for (const event of events) {
      const realmId = String(event.realmId || "");
      if (!realmId) continue;

      const mapping = await getMapping(realmId);
      if (!mapping) {
        console.log(`No Excel mapping found for realm ${realmId}`);
        continue;
      }

      const graphToken = await getGraphToken(mapping.excel_user);
      const entities = event.dataChangeEvent?.entities || [];

      for (const entity of entities) {
        if (entity.operation === "Delete") continue;

        const tableEntry = Object.entries(syncTables).find(
          ([, config]) => config.entity === entity.name
        );

        if (!tableEntry) continue;

        const [tableName, table] = tableEntry;

        const queryResponse = await queryQuickBooks(
          realmId,
          `SELECT * FROM ${entity.name} WHERE Id='${entity.id}'`
        );

        const record = queryResponse?.[entity.name]?.[0];
        if (!record) continue;

        const row = table.map(record);

        await writeRows(
          graphToken,
          mapping.excel_user,
          mapping.file_id,
          tableName,
          [row]
        );
      }
    }

    return res.status(200).send("Webhook processed");
  } catch (error) {
    console.error("Webhook error:", error);

    // Try to extract realmId if available
    const realmId = req.body?.eventNotifications?.[0]?.realmId;

    let mapping = null;
    if (realmId) {
      mapping = await getMapping(realmId).catch(() => null);
    }

    const handled = handleExcelAuthError(req, res, error, mapping);
    if (handled) return;

    return res.status(200).send("Webhook handled with error");
  }
});

module.exports = router;