const crypto = require("crypto");

/*
========================================
GENERATE CONSISTENT HASH
========================================
*/
function generateHash(values) {
  return crypto
    .createHash("md5")
    .update(
      values
        .map(v => (v === null || v === undefined ? "" : String(v).trim()))
        .join("|")
    )
    .digest("hex");
}

module.exports = {
  generateHash
};