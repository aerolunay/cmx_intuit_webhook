import qbLogo from "../assets/quickBooksLogo.png";
import excelLogo from "../assets/excelOnlineLogo.png";
import arrow from "../assets/syncArrowGreen.png";

export default function ConnectQBO() {
  return (
    <div className="w-screen h-screen flex items-center justify-center 
      bg-gradient-to-br from-blue-200 via-blue-50 to-indigo-300">

      <div className="bg-white p-10 rounded-2xl shadow-xl w-[420px] text-center">

        {/* Title */}
        <h2 className="text-lg font-semibold mb-6 leading-snug">
          QuickBooks - Excel Online <br /> Integration
        </h2>

        {/* Logos */}
        <div className="flex items-center justify-center gap-4 mb-8">
          <img src={qbLogo} alt="QuickBooks" className="w-14 h-14" />
          <img src={arrow} alt="Sync" className="w-8 h-8" />
          <img src={excelLogo} alt="Excel" className="w-14 h-14" />
        </div>

        {/* Button */}
        <button
          onClick={() => (window.location.href = "/auth/qbo")}
          className="w-full bg-blue-600 hover:bg-blue-700 text-white py-3 rounded-lg font-semibold transition"
        >
          Connect to QuickBooks
        </button>

        {/* Footer */}
        <p className="mt-8 text-sm text-gray-700 font-medium">
          Powered by JF Operating Systems
        </p>

        <p className="text-xs text-gray-500 mt-1">
          Secure OAuth integration between QuickBooks and Microsoft Excel Online.
        </p>

      </div>
    </div>
  );
}