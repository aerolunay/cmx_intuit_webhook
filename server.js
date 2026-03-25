// server.js

require("dotenv").config();
const express = require("express");
const session = require("express-session");
const path = require("path");

const qboAuthRoutes = require("./routes/qboAuthRoutes");
const qboSyncRoutes = require("./routes/qboSyncRoutes");
const qboWebhookRoutes = require("./routes/qboWebhookRoutes");
const excelAuthRoutes = require("./routes/excelAuthRoutes");
const configRoutes = require("./routes/configRoutes");

const { runExcelToQbSync } = require("./services/sync/excelToQbPoller");

const app = express();

/*
----------------------------------------
BODY PARSER
----------------------------------------
*/
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

/*
----------------------------------------
SESSION
----------------------------------------
*/
app.use(
  session({
    secret: "cmx-intuit-session-secret",
    resave: false,
    saveUninitialized: true,
    cookie: {
      secure: false
    }
  })
);

/*
----------------------------------------
🔥 SERVE FRONTEND FIRST
----------------------------------------
*/
app.use(express.static("public"));
app.use("/assets", express.static(path.join(__dirname, "assets")));

/*
----------------------------------------
API ROUTES
----------------------------------------
*/
app.use("/auth", qboAuthRoutes);
app.use("/auth", excelAuthRoutes);
app.use("/sync", qboSyncRoutes);
app.use("/", qboWebhookRoutes);
app.use("/config", configRoutes);

/*
----------------------------------------
OPTIONAL HEALTH CHECK
----------------------------------------
*/
app.get("/api", (req, res) => {
  res.send("CMX Intuit Webhook Service Running");
});

/*
----------------------------------------
🔥 POLLER
----------------------------------------
*/
setInterval(runExcelToQbSync, 60000);

// optional: run immediately on startup
runExcelToQbSync();

/*
----------------------------------------
START SERVER
----------------------------------------
*/
app.listen(process.env.PORT || 5015, () => {
  console.log(`Server running on port ${process.env.PORT || 5015}`);
});