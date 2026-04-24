import React, { useState } from "react";
import EmailStep from "../components/auth/EmailStep";
import PurchaseCodeStep from "../components/auth/PurchaseCodeStep";
import OtpStep from "../components/auth/OtpStep";
import jflogo from "../assets/jfos_logo.png";

const SERVER_URL = import.meta.env.VITE_SERVER_URL || "";

export default function LoginPage({ onLoginSuccess }) {
  const [step, setStep] = useState("email");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [otpCooldown, setOtpCooldown] = useState(0);

  // =====================================
  // API HELPER
  // =====================================
  const postJson = async (url, body) => {
    try {
      const res = await fetch(`${SERVER_URL}${url}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(body),
      });

      const data = await res.json().catch(() => ({}));
      return { ok: res.ok, data };
    } catch (err) {
      return { ok: false, data: {} };
    }
  };

  // =====================================
  // STEP 1: CHECK EMAIL
  // =====================================
  const handleCheckEmail = async (inputEmail) => {
    if (!inputEmail) return;

    try {
      setLoading(true);
      setError("");
      setInfo("");

      const normalizedEmail = inputEmail.trim().toLowerCase();
      setEmail(normalizedEmail);

      const { ok, data } = await postJson("/api/auth/email/check-email", {
        email: normalizedEmail,
      });

      if (!ok || data.success === false) {
        setError(data.message || "Unable to check email.");
        return;
      }

      // EXISTING USER → SEND OTP
      if (data.exists) {
        const otpRes = await postJson("/api/auth/email/send-otp", {
          email: normalizedEmail,
        });

        if (!otpRes.ok || otpRes.data.success === false) {
          setError(otpRes.data.message || "Unable to send OTP.");
          return;
        }

        setInfo("OTP sent to your email.");
        setStep("otp");
        setOtpCooldown(60);
      } else {
        // NEW USER → PURCHASE CODE
        setStep("purchaseCode");
      }
    } catch (err) {
      console.error(err);
      setError("Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  // =====================================
  // STEP 2: VALIDATE PURCHASE CODE
  // =====================================
  const handleValidateCode = async (code) => {
    if (!code) return;

    try {
      setLoading(true);
      setError("");
      setInfo("");

      const { ok, data } = await postJson("/api/auth/email/validate-code", {
        email,
        code,
      });

      if (!ok || data.success === false) {
        setError(data.message || "Invalid purchase confirmation code.");
        return;
      }

      setInfo("Code accepted. OTP sent to your email.");
      setStep("otp");
      setOtpCooldown(60);
    } catch (err) {
      console.error(err);
      setError("Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  // =====================================
  // STEP 3: VERIFY OTP
  // =====================================
  const handleVerifyOtp = async (otp) => {
    if (!otp || otp.length < 6) return;

    try {
      setLoading(true);
      setError("");
      setInfo("");

      const { ok, data } = await postJson("/api/auth/email/verify-otp", {
        email,
        otp,
      });

      if (!ok || data.success === false) {
        setError(data.message || "Invalid or expired OTP.");
        return;
      }

      setInfo("Login successful.");

      // 🔥 CRITICAL FIX
      if (onLoginSuccess) {
        onLoginSuccess();
      }
    } catch (err) {
      console.error(err);
      setError("Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  // =====================================
  // RESEND OTP
  // =====================================
  const handleResendOtp = async () => {
    if (otpCooldown > 0) return; // prevent spam

    try {
      setLoading(true);
      setError("");
      setInfo("");

      const { ok, data } = await postJson("/api/auth/email/send-otp", {
        email,
      });

      if (!ok || data.success === false) {
        setError(data.message || "Unable to resend OTP.");
        return;
      }

      setInfo("A new OTP has been sent.");
      setOtpCooldown(60);
    } catch (err) {
      console.error(err);
      setError("Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  // =====================================
  // UI
  // =====================================
  return (
    <div className="min-h-screen bg-[#f6f8fb] flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-gray-100 p-6 md:p-8">

        {/* HEADER */}
        <div className="mb-6 text-center">
          <div className="flex items-center justify-center mb-4">
            <img
              src={jflogo}
              alt="JF Operating Systems"
              className="h-24 w-auto object-contain"
            />
          </div>
          <h1 className="text-2xl font-bold text-[#003b5c]">Sign in</h1>
          <p className="text-sm text-gray-500 mt-2">
            Secure login with email and one-time passcode
          </p>
        </div>

        {/* STEPS */}
        <div className="mb-5 flex items-center justify-center gap-2 text-xs font-medium">
          {["email", "purchaseCode", "otp"].map((s) => (
            <span
              key={s}
              className={`px-3 py-1 rounded-full ${
                step === s
                  ? "bg-[#003b5c] text-white"
                  : "bg-gray-100 text-gray-500"
              }`}
            >
              {s === "purchaseCode" ? "Registration Code" : s.toUpperCase()}
            </span>
          ))}
        </div>

        {/* ALERTS */}
        {error && (
          <div className="mb-4 rounded-xl bg-red-50 border border-red-200 text-red-700 px-4 py-3 text-sm">
            {error}
          </div>
        )}

        {info && (
          <div className="mb-4 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 px-4 py-3 text-sm">
            {info}
          </div>
        )}

        {/* STEPS */}
        {step === "email" && (
          <EmailStep
            loading={loading}
            defaultEmail={email}
            onSubmit={handleCheckEmail}
          />
        )}

        {step === "purchaseCode" && (
          <>
            <div className="mb-4 text-sm text-gray-600 text-center">
              Your registration code was sent to your email during sign-up.
            </div>

            <PurchaseCodeStep
              email={email}
              loading={loading}
              onBack={() => setStep("email")}
              onSubmit={handleValidateCode}
            />

            <div className="mt-5 mb-4 text-sm text-center">
              <a
                href="#"
                className="text-[#003b5c] font-semibold hover:underline"
              >
                Or Sign Up Here
              </a>
            </div>
          </>
        )}

        {step === "otp" && (
          <OtpStep
            email={email}
            loading={loading}
            cooldown={otpCooldown}
            setCooldown={setOtpCooldown}
            onBack={() => setStep("email")}
            onVerify={handleVerifyOtp}
            onResend={handleResendOtp}
          />
        )}
      </div>
    </div>
  );
}