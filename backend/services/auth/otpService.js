const pool = require("../core/db");
const sendEmail = require("../core/emailService");

// =====================================
// GENERATE OTP
// =====================================
exports.generateOtp = () => {
  return Math.floor(100000 + Math.random() * 900000);
};

// =====================================
// SEND OTP
// =====================================
exports.sendOtp = async (email) => {
  const otp = exports.generateOtp();

  try {
    // 🔥 Invalidate old OTPs
    await pool.execute(`
      UPDATE otp_codes 
      SET is_used = 1 
      WHERE email = ? AND is_used = 0
    `, [email]);

    // 🔑 Insert new OTP
    await pool.execute(`
      INSERT INTO otp_codes (email, otp, expires_at)
      VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 5 MINUTE))
    `, [email, otp]);

    // 📧 Send Email
    await sendEmail({
      to: email,
      subject: "Your Verification Code",
      text: `Your verification code is ${otp}. It expires in 5 minutes.`,

      html: `
      <div style="margin:0; padding:0; background:#f4f6f8;">
        <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6f8; padding:20px 0;">
          <tr>
            <td align="center">

              <table width="600" cellpadding="0" cellspacing="0" style="background:#ffffff; border-radius:10px; overflow:hidden; font-family: Arial, sans-serif;">

                <!-- HEADER -->
                <tr>
                  <td style="background:#1f5b63; color:#ffffff; text-align:center; padding:20px; font-size:20px; font-weight:bold;">
                    JF Operating Systems
                  </td>
                </tr>

                <!-- BODY -->
                <tr>
                  <td style="padding:30px; color:#333; text-align:center;">

                    <p style="text-align:left; margin:0 0 15px 0;">Hi,</p>

                    <p style="font-size:18px; margin:0 0 20px 0;">
                      Use the code below to complete your sign-in:
                    </p>

                    <div style="font-size:40px; font-weight:bold; letter-spacing:8px; margin:20px 0;">
                      ${otp}
                    </div>

                    <p style="margin:20px 0;">
                      This code will expire in <b>5 minutes</b>.
                    </p>

                    <p style="font-size:13px; color:#777; margin-top:25px;">
                      If you did not request this code and suspect unauthorized access,
                      please contact us immediately:
                    </p>

                    <p style="color:#1f5b63; font-weight:bold; margin-top:5px;">
                      support@jfoperatingsystems.com
                    </p>

                  </td>
                </tr>

                <!-- FOOTER -->
                <tr>
                  <td style="padding:20px; text-align:center; font-size:12px; color:#777;">

                    <p style="margin-bottom:10px;">
                      Unauthorized use of this system is subject to applicable cybersecurity laws.
                    </p>

                    <hr style="border:none; border-top:1px solid #ddd; margin:15px 0;" />

                    <p style="margin:5px 0;"><b>Powered by JF Operating Systems</b></p>

                    <p style="margin:5px 0;">
                      <a href="https://www.jfoperatingsystems.com" style="color:#1f5b63; text-decoration:none;">
                        www.jfoperatingsystems.com
                      </a>
                    </p>

                  </td>
                </tr>

              </table>

            </td>
          </tr>
        </table>
      </div>
      `
    });

    return true;

  } catch (err) {
    console.error("sendOtp error:", err);
    throw err;
  }
};

// =====================================
// VERIFY OTP
// =====================================
exports.verifyOtp = async (email, otp) => {
  try {
    const [rows] = await pool.execute(`
      SELECT * FROM otp_codes
      WHERE email = ?
      AND otp = ?
      AND is_used = 0
      AND expires_at > NOW()
      LIMIT 1
    `, [email, otp]);

    if (!rows.length) return false;

    // ✅ mark used
    await pool.execute(
      `UPDATE otp_codes SET is_used = 1 WHERE id = ?`,
      [rows[0].id]
    );

    return true;

  } catch (err) {
    console.error("verifyOtp error:", err);
    return false;
  }
};