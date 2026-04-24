import React, { useState } from "react";

export default function EmailStep({ defaultEmail = "", loading, onSubmit }) {
  const [email, setEmail] = useState(defaultEmail);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!email.trim()) return;
    onSubmit(email);
  };

  return (
    <form onSubmit={handleSubmit}>
      <label className="block text-sm font-medium text-gray-700 mb-2">
        Email address
      </label>

      <input
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="name@company.com"
        className="w-full rounded-xl border border-gray-300 px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-[#003b5c]"
        autoComplete="email"
      />

      <button
        type="submit"
        disabled={loading}
        className="w-full mt-4 rounded-xl bg-[#003b5c] hover:bg-[#002d46] text-white py-3 font-semibold transition disabled:opacity-50"
      >
        {loading ? "Please wait..." : "Continue"}
      </button>
    </form>
  );
}