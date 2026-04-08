const pool = require("../core/db");

const { runSync } = require("./bidirectionalSyncEngine");

const runningLocks = new Set();

/*
========================================
GET ALL ACTIVE CONNECTIONS
========================================
*/
async function getActiveConnections() {
  const [rows] = await pool.execute(
    `
    SELECT realm_id
    FROM qb_excel_connections
    WHERE access_token IS NOT NULL
    `
  );

  return rows.map(r => r.realm_id);
}

/*
========================================
RUN SCHEDULER LOOP
========================================
*/
async function schedulerLoop() {

  console.log("⏱️ Scheduler tick...");

  try {

    const realms = await getActiveConnections();

    for (const realmId of realms) {

      /*
      ========================================
      SKIP IF ALREADY RUNNING
      ========================================
      */
      if (runningLocks.has(realmId)) {
        console.log(`⏳ Skipping ${realmId} (already running)`);
        continue;
      }

      /*
      ========================================
      LOCK
      ========================================
      */
      runningLocks.add(realmId);

      console.log(`🚀 Auto-sync start: ${realmId}`);

      /*
      ========================================
      RUN ASYNC (DON'T BLOCK LOOP)
      ========================================
      */
      runSync({ realmId })
        .catch(err => {
          console.error(`❌ Scheduler error (${realmId}):`, err.message);
        })
        .finally(() => {
          runningLocks.delete(realmId);
          console.log(`🔓 Released lock: ${realmId}`);
        });
    }

  } catch (err) {
    console.error("❌ Scheduler failed:", err.message);
  }
}

/*
========================================
START SCHEDULER
========================================
*/
function startScheduler(intervalMs = 30000) {

  console.log(`🟢 Scheduler started (${intervalMs / 1000}s interval)`);

  setInterval(schedulerLoop, intervalMs);
}

module.exports = {
  startScheduler
};