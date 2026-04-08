export default function SyncSuccess() {
  return (
    <div className="w-screen h-screen flex items-center justify-center bg-gradient-to-br from-blue-200 via-blue-50 to-indigo-300">

      <div className="bg-white p-8 rounded-xl shadow-lg text-center w-[360px]">

        <div className="text-green-600 text-xl font-bold mb-4">
          ✅ QBO - Excel Sync Successful
        </div>

        <div className="text-gray-600 text-sm mb-6">
          You may now close this page.
        </div>

        <div className="text-xs text-gray-400 leading-relaxed">
          QBO - Excel Custom Integration <br />
          Powered by: JF Operating Systems <br />
          © 2026 All Rights Reserved
        </div>

      </div>

    </div>
  );
}