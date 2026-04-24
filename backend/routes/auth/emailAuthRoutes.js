const express = require("express");
const router = express.Router();

const emailAuthService = require("../../services/auth/emailAuthService");

// 1. check email
router.post("/check-email", emailAuthService.checkEmail);

// 2. validate purchase code
router.post("/validate-code", emailAuthService.validatePurchaseCode);

// 3. send OTP
router.post("/send-otp", emailAuthService.sendOtp);

// 4. verify OTP
router.post("/verify-otp", emailAuthService.verifyOtp);

router.get("/session", async (req, res) => {
  if (req.session?.user) {
    return res.json({
      success: true,
      user: req.session.user,
    });
  }

  res.json({ success: false });
});

module.exports = router;