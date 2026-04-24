import React, { useEffect, useRef, useState } from "react";

export default function OtpStep({
  email,
  loading,
  cooldown,
  setCooldown,
  onBack,
  onVerify,
  onResend,
}) {
  const [digits, setDigits] = useState(["", "", "", "", "", ""]);
  const inputsRef = useRef([]);

  useEffect(() => {
    if (cooldown <= 0) return;

    const timer = setInterval(() => {
      setCooldown((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [cooldown, setCooldown]);

  const updateDigit = (index, value) => {
    if (!/^\d?$/.test(value)) return;

    const next = [...digits];
    next[index] = value;
    setDigits(next);

    if (value && index < 5) {
      inputsRef.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index, e) => {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      inputsRef.current[index - 1]?.focus();
    }
  };

  const handlePaste = (e) => {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (!pasted) return;

    const next = ["", "", "", "", "", ""];
    pasted.split("").forEach((char, i) => {
      next[i] = char;
    });
    setDigits(next);

    const focusIndex = Math.min(pasted.length, 5);
    inputsRef.current[focusIndex]?.focus();
    e.preventDefault();
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const otp = digits.join("");
    if (otp.length !== 6) return;
    onVerify(otp);
  };

  return (
    <form onSubmit={handleSubmit}>
      <div className="mb-4">
        <p className="text-sm text-gray-600">Enter the 6-digit code sent to</p>
        <p className="text-sm font-semibold text-[#003b5c] break-all">{email}</p>
      </div>

      <div className="flex justify-between gap-2 mb-4" onPaste={handlePaste}>
        {digits.map((digit, index) => (
          <input
            key={index}
            ref={(el) => (inputsRef.current[index] = el)}
            type="text"
            inputMode="numeric"
            maxLength={1}
            value={digit}
            onChange={(e) => updateDigit(index, e.target.value)}
            onKeyDown={(e) => handleKeyDown(index, e)}
            className="w-12 h-14 text-center text-xl font-bold rounded-xl border border-gray-300 outline-none focus:ring-2 focus:ring-[#003b5c]"
          />
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={onBack}
          disabled={loading}
          className="rounded-xl border border-gray-300 text-gray-700 py-3 font-semibold transition hover:bg-gray-50 disabled:opacity-50"
        >
          Back
        </button>

        <button
          type="submit"
          disabled={loading}
          className="rounded-xl bg-[#003b5c] hover:bg-[#002d46] text-white py-3 font-semibold transition disabled:opacity-50"
        >
          {loading ? "Verifying..." : "Verify OTP"}
        </button>
      </div>

      <div className="mt-4 text-center">
        {cooldown > 0 ? (
          <p className="text-xs text-gray-500">
            Resend available in {cooldown}s
          </p>
        ) : (
          <button
            type="button"
            onClick={onResend}
            disabled={loading}
            className="text-sm font-semibold text-[#003b5c] hover:underline disabled:opacity-50"
          >
            Resend OTP
          </button>
        )}
      </div>
    </form>
  );
}