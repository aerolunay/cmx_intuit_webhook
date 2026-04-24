const pool = require("../core/db");

// =====================================
// VALIDATE CODE
// =====================================
exports.validateCode = async (code, email) => {
  const [rows] = await pool.execute(`
    SELECT * FROM purchase_codes
    WHERE code = ?
    AND is_used = 0
    AND LOWER(email) = LOWER(?)
    LIMIT 1
  `, [code, email]);

  return rows[0] || null;
};

// =====================================
// ASSIGN CODE TO USER
// =====================================
exports.assignCodeToUser = async (codeId, userId) => {

  // 🔗 mark code as used + tie to user
  await pool.execute(`
    UPDATE purchase_codes
    SET is_used = 1,
        user_id = ?,
        used_at = NOW()
    WHERE id = ?
  `, [userId, codeId]);

  // 🔗 link back to user (optional but recommended)
  await pool.execute(`
    UPDATE users
    SET purchase_code_id = ?
    WHERE id = ?
  `, [codeId, userId]);
};