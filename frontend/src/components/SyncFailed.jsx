import { useEffect, useState } from "react";

export default function SyncFailed() {

  const [message, setMessage] = useState("");
  const [user, setUser] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);

    setMessage(params.get("message") || "Unknown error");

    // 🔥 OPTIONAL: if you pass userEmail later
    setUser(params.get("user") || "");
  }, []);

  const handleBack = () => {
    window.location.replace("/");
  };

  return (
    <div className="w-screen h-screen flex items-center justify-center bg-gradient-to-br from-red-200 via-red-50 to-pink-200">

      <div className="bg-white p-8 rounded-xl shadow-lg text-center w-[380px]">

        <div className="text-red-600 text-xl font-bold mb-4">
          ❌ QBO - Excel Sync Failed
        </div>

        {/* 🔥 AUTH STATUS */}
        {user && (
          <div className="text-xs text-blue-600 mb-3">
            Authenticated as: <strong>{user}</strong>
          </div>
        )}

        <div className="text-gray-700 text-sm mb-3 break-words">
          {message}
        </div>

        <div className="text-gray-500 text-sm mb-6">
          Please try again later or contact your system administrator.
        </div>

        <button
          onClick={handleBack}
          className="w-full bg-red-600 hover:bg-red-700 text-white py-2 rounded-lg font-semibold transition mb-4"
        >
          ← Back to Integration
        </button>

        <div className="text-xs text-gray-400 leading-relaxed">
          QBO - Excel Custom Integration <br />
          Powered by: JF Operating Systems <br />
          © 2026 All Rights Reserved
        </div>

      </div>

    </div>
  );
}