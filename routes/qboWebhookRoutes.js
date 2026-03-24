//routes/qboWebhookRoutes.js

const express = require("express");

const { queryQuickBooks } = require("../services/qbo/qboApiService");
const { writeRows } = require("../services/excel/excelBulkWriter");
const { getGraphToken } = require("../services/excel/excelGraphService");

const syncTables = require("../config/syncTables");

const router = express.Router();

router.post("/webhook/qbo", async (req, res) => {

  try {

    console.log("===== QUICKBOOKS WEBHOOK RECEIVED =====");

    const events = req.body?.eventNotifications || [];

    if (!events.length) {

      console.log("No webhook events found");

      return res.status(200).send("No events");

    }

    const graphToken = await getGraphToken();

    for (const event of events) {

      const realmId = event.realmId;

      const entities = event.dataChangeEvent?.entities || [];

      for (const entity of entities) {

        console.log(`Webhook entity: ${entity.name} | ${entity.operation}`);

        if (entity.operation === "Delete") {
          console.log("Delete ignored");
          continue;
        }

        // find table mapping
        const tableEntry = Object.entries(syncTables)
          .find(([name, config]) => config.entity === entity.name);

        if (!tableEntry) {
          console.log(`No sync table configured for ${entity.name}`);
          continue;
        }

        const [tableName, table] = tableEntry;

        console.log(`Syncing webhook record to ${tableName}`);

        const query = `SELECT * FROM ${entity.name} WHERE Id='${entity.id}'`;

        const result = await queryQuickBooks(realmId, query);

        const record = result?.QueryResponse?.[entity.name]?.[0];

        if (!record) {

          console.log(`${entity.name} record not found`);

          continue;

        }

        const row = table.map(record);

        await writeRows(
          graphToken,
          tableName,
          [row]
        );

        console.log(`${tableName} updated from webhook`);

      }

    }

    res.status(200).send("Webhook processed");

  } catch (error) {

    console.error("Webhook error:", error.response?.data || error);

    res.status(200).send("Webhook handled with error");

  }

});

module.exports = router;