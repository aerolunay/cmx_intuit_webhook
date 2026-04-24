import React, { useState } from "react";

export default function PurchaseCodeStep({
  email,
  loading,
  onBack,
  onSubmit,
}) {
  const [code, setCode] = useState("");

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!code.trim()) return;
    onSubmit(code.trim());
  };

  return (
    <form onSubmit={handleSubmit}>
      <div className="mb-4">
        <p className="text-sm text-gray-600">
          No account found for:
        </p>
        <p className="text-sm font-semibold text-[#003b5c] break-all">{email}</p>
      </div>

      <label className="block text-sm font-medium text-gray-700 mb-2">
        Registration code
      </label>

      <input
        type="text"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        placeholder="Enter your code"
        className="w-full rounded-xl border border-gray-300 px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-[#003b5c]"
      />

      <p className="mt-3 text-xs text-gray-500">
        If your code is incorrect, you may try again or contact support.
      </p>

      <div className="mt-4 grid grid-cols-2 gap-3">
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
          {loading ? "Checking..." : "Validate Code"}
        </button>
      </div>
    </form>
  );
}