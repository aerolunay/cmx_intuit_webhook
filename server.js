const express = require("express");
require("dotenv").config();

const qboAuthRoutes = require("./routes/qboAuthRoutes");
const qboSyncRoutes = require("./routes/qboSyncRoutes");

const app = express();

app.use(express.json());

app.get("/", (req, res) => {
  res.send("CMX Intuit Webhook Service Running");
});

app.post("/webhook/qbo", (req, res) => {
  try {
    console.log("QuickBooks Webhook Received");
    console.log(JSON.stringify(req.body, null, 2));
    res.status(200).send("Webhook received");
  } catch (err) {
    console.error("Webhook error:", err);
    res.status(200).send("ok");
  }
});

app.use("/auth", qboAuthRoutes);
app.use("/sync", qboSyncRoutes);

app.listen(process.env.PORT || 5015, () => {
  console.log(`Server running on port ${process.env.PORT || 5015}`);
});