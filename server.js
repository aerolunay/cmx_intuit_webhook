// server.js

require("dotenv").config();
const express = require("express");
const session = require("express-session");

const qboAuthRoutes = require("./routes/qboAuthRoutes");
const qboSyncRoutes = require("./routes/qboSyncRoutes");
const qboWebhookRoutes = require("./routes/qboWebhookRoutes");
const excelAuthRoutes = require("./routes/excelAuthRoutes");
const excelTestRoutes = require("./tests/excelTest");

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
SESSION (REQUIRED FOR QBO OAUTH STATE)
----------------------------------------
*/
app.use(
  session({
    secret: "cmx-intuit-session-secret",
    resave: false,
    saveUninitialized: true,
    cookie: {
      secure: false // true only if using HTTPS
    }
  })
);

/*
----------------------------------------
ROOT
----------------------------------------
*/
app.get("/", (req, res) => {
  res.send("CMX Intuit Webhook Service Running");
});

/*
----------------------------------------
ROUTES
----------------------------------------
*/
app.use("/auth", qboAuthRoutes);
app.use("/auth", excelAuthRoutes);
app.use("/sync", qboSyncRoutes);
app.use("/", qboWebhookRoutes);
app.use("/test", excelTestRoutes);

/*
----------------------------------------
START SERVER
----------------------------------------
*/
app.listen(process.env.PORT || 5015, () => {
  console.log(`Server running on port ${process.env.PORT || 5015}`);
});