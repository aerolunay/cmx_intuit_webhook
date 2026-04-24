const pool = require("../core/db");
const otpService = require("./otpService");
const purchaseCodeService = require("./purchaseCodeService");

// =====================================
// 1. CHECK EMAIL
// =====================================
exports.checkEmail = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({
        success: false,
        message: "Email is required"
      });
    }

    const [rows] = await pool.execute(
      `SELECT id FROM users WHERE email = ?`,
      [email]
    );

    return res.json({
      success: true,
      exists: rows.length > 0
    });

  } catch (err) {
    console.error("checkEmail error:", err);
    res.status(500).json({ success: false });
  }
};

// =====================================
// 2. VALIDATE PURCHASE CODE + CREATE USER
// =====================================
exports.validatePurchaseCode = async (req, res) => {
  try {
    const { email, code } = req.body;

    if (!email || !code) {
      return res.status(400).json({
        success: false,
        message: "Email and code are required"
      });
    }

    // 🔒 Check if user already exists
    const [existing] = await pool.execute(
      `SELECT id FROM users WHERE email = ?`,
      [email]
    );

    if (existing.length) {
      return res.json({
        success: false,
        message: "User already registered"
      });
    }

    // 🔑 Validate purchase code
    const codeData = await purchaseCodeService.validateCode(code, email);

    if (!codeData) {
      return res.json({
        success: false,
        message: "Invalid code or email mismatch"
      });
    }

    // 👤 Create user
    const [userRes] = await pool.execute(
      `INSERT INTO users (email) VALUES (?)`,
      [email]
    );

    const userId = userRes.insertId;

    // 🔗 Tie purchase code to user
    await purchaseCodeService.assignCodeToUser(codeData.id, userId);

    // 📧 Send OTP immediately
    await otpService.sendOtp(email);

    return res.json({
      success: true,
      next: "otp"
    });

  } catch (err) {
    console.error("validatePurchaseCode error:", err);
    res.status(500).json({ success: false });
  }
};

// =====================================
// 3. SEND OTP (FOR EXISTING USERS)
// =====================================
exports.sendOtp = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({
        success: false,
        message: "Email is required"
      });
    }

    // 🔒 Only allow if user exists
    const [rows] = await pool.execute(
      `SELECT id FROM users WHERE email = ?`,
      [email]
    );

    if (!rows.length) {
      return res.json({
        success: false,
        message: "User not found"
      });
    }

    await otpService.sendOtp(email);

    return res.json({
      success: true,
      message: "OTP sent"
    });

  } catch (err) {
    console.error("sendOtp error:", err);
    res.status(500).json({ success: false });
  }
};

// =====================================
// 4. VERIFY OTP
// =====================================
exports.verifyOtp = async (req, res) => {
  try {
    const { email, otp } = req.body;

    if (!email || !otp) {
      return res.status(400).json({
        success: false,
        message: "Email and OTP are required"
      });
    }

    const isValid = await otpService.verifyOtp(email, otp);

    if (!isValid) {
      return res.json({
        success: false,
        message: "Invalid or expired OTP"
      });
    }

    // ✅ Mark user verified
    await pool.execute(
      `UPDATE users SET is_verified = TRUE WHERE email = ?`,
      [email]
    );

    // 🔐 CREATE SESSION (IMPORTANT)
    req.session.user = {
      email
    };

    return res.json({
      success: true,
      message: "Login successful"
    });

  } catch (err) {
    console.error("verifyOtp error:", err);
    res.status(500).json({ success: false });
  }
};