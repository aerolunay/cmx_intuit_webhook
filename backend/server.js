require("dotenv").config();
const express = require("express");
const session = require("express-session");
const path = require("path");

const excelAuthRoutes = require("./routes/auth/excelAuthRoutes");
const qboAuthRoutes = require("./routes/auth/qboAuthRoutes");

const datasetRoutes = require("./routes/saas/datasetRoutes");
const syncRoutes = require("./routes/saas/syncRoutes");
const onboardingRoutes = require("./routes/saas/onboardingRoutes");
const progressRoutes = require("./routes/saas/progressRoutes");
const syncStartRoutes = require("./routes/saas/syncStartRoutes");

const { startScheduler } = require("./services/sync/scheduler");

const app = express();

/*
========================================
BODY PARSER
========================================
*/
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

/*
========================================
SESSION
========================================
*/
app.use(
  session({
    secret: process.env.SESSION_SECRET || "cmx-saas-secret",
    resave: false,
    saveUninitialized: true,
    cookie: { secure: false },
  })
);

/*
========================================
TEST ROUTE
========================================
*/
const testRoute = require("./routes/testRoute");
app.use("/api/test", testRoute);

/*
=======================================
API + AUTH ROUTES
=======================================
*/
app.use("/auth/excel", excelAuthRoutes);
app.use("/auth/qbo", qboAuthRoutes);

app.use("/api/saas/datasets", datasetRoutes);
app.use("/api/saas/sync", syncRoutes);
app.use("/api/saas/onboarding", onboardingRoutes);
app.use("/api/saas/progress", progressRoutes);
app.use("/api/saas/sync-start", syncStartRoutes);
app.use("/api/auth/email", require("./routes/auth/emailAuthRoutes"));

/*
========================================
HEALTH CHECK
========================================
*/
app.get("/api", (req, res) => {
  res.send("CMX SaaS Sync API Running");
});

/*
========================================
🔥 SERVE REACT BUILD (PRODUCTION ONLY)
========================================
*/
if (process.env.NODE_ENV === "production") {
  const frontendPath = path.join(__dirname, "../frontend/dist");

  app.use(express.static(frontendPath));

  app.get("*", (req, res) => {
    if (req.path.startsWith("/api") || req.path.startsWith("/auth")) {
      return res.status(404).end();
    }

    res.sendFile(path.join(frontendPath, "index.html"));
  });
}

/*
========================================
START SERVER
========================================
*/
const PORT = process.env.PORT || 5016;

app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  startScheduler(300000);
});