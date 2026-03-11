const express = require("express");
const { queryQuickBooks } = require("../services/qboApiService");

const router = express.Router();

router.post("/webhook/qbo", async (req, res) => {

  try {

    const events = req.body.eventNotifications;

    if (!events) {
      return res.status(200).send("No events");
    }

    for (const event of events) {

      const realmId = event.realmId;

      const entities = event.dataChangeEvent.entities;

      for (const entity of entities) {

        console.log("Webhook entity:", entity.name, entity.operation);

        // Example: Customer change
        if (entity.name === "Customer") {

          const data = await queryQuickBooks(
            realmId,
            `SELECT * FROM Customer WHERE Id='${entity.id}'`
          );

          console.log("Fetched updated customer:", data);

          // Next step → send to Excel
        }

      }

    }

    res.status(200).send("Webhook processed");

  } catch (err) {

    console.error("Webhook error:", err);

    res.status(200).send("Webhook error handled");

  }

});

module.exports = router;