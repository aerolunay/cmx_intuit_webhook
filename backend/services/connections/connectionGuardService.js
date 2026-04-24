const pool = require("../core/db");

exports.ensureSingleActiveConnection = async (userId) => {
  const [rows] = await pool.execute(`
    SELECT id FROM qbo_connections
    WHERE user_id = ? AND is_active = TRUE
  `, [userId]);

  if (rows.length) {
    throw new Error("User already has an active QBO-Excel connection");
  }
};