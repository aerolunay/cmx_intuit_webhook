import { useState, useEffect, useRef } from "react";

import qbLogo from "../assets/quickBooksLogo.png";
import excelLogo from "../assets/excelOnlineLogo.png";
import arrow from "../assets/syncArrowGreen.png";

import ProgressModal from "./ProgressModal";

const DATASET_OPTIONS = [
  "Customers",
  "Invoices",
  "Bills",
  "Vendors",
  "Accounts",
  "Items"
];

export default function SyncForm({ realmId }) {

  const [excelLink, setExcelLink] = useState("");
  const [datasets, setDatasets] = useState(["Customers"]);
  const [progress, setProgress] = useState(null);
  const pollingRef = useRef(null);

  /*
  ========================================
  HANDLE RETURN FROM OAUTH
  ========================================
  */
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);

    const syncStart = params.get("syncStart");
    const realm = params.get("realmId");
    const datasetsParam = params.get("datasets");

    if (syncStart && realm) {

      const parsedDatasets = datasetsParam
        ? JSON.parse(decodeURIComponent(datasetsParam))
        : ["Customers"];

      startSync(realm, parsedDatasets);
    }

    // 🔥 clean URL
    window.history.replaceState({}, "", window.location.pathname);

  }, []);

  /*
  ========================================
  START SYNC
  ========================================
  */
  const startSync = async (realmId, datasets) => {

    // 🔥 show modal immediately
    setProgress({
      status: "starting",
      datasets: datasets.map(d => ({
        name: d,
        status: "pending"
      }))
    });

    await fetch("/api/saas/sync-start/start", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ realmId, datasets })
    });

    startPolling(realmId);
  };

  /*
  ========================================
  POLLING
  ========================================
  */
  const startPolling = (realmId) => {

    pollingRef.current = setInterval(async () => {
      try {
        const res = await fetch(`/api/saas/progress/${realmId}`);
        const data = await res.json();

        if (!data) return;

        setProgress(data);

        /*
        ========================================
        SUCCESS
        ========================================
        */
        if (data.status === "completed") {

          clearInterval(pollingRef.current);

          // 🔥 allow user to SEE final checkmarks
          setTimeout(() => {
            window.location.href = "/?page=success";
          }, 1200);
        }

        /*
        ========================================
        FAILED
        ========================================
        */
        if (data.status === "failed") {

          clearInterval(pollingRef.current);

          setTimeout(() => {
            window.location.href = `/?page=failed&message=${encodeURIComponent(data.error || "Sync failed")}`;
          }, 1200);
        }

      } catch (err) {

        clearInterval(pollingRef.current);

        window.location.href = `/failed?message=Progress polling failed`;
      }

    }, 3000);
  };

  /*
  ========================================
  CONNECT MICROSOFT
  ========================================
  */
  const connectMicrosoft = () => {

    const params = new URLSearchParams({
      realmId,
      excelLink,
      datasets: JSON.stringify(datasets)
    });

    window.location.href = `${window.location.origin}/auth/excel?${params.toString()}`;
  };

  /*
  ========================================
  TOGGLE DATASET
  ========================================
  */
  const toggleDataset = (dataset) => {
    setDatasets((prev) =>
      prev.includes(dataset)
        ? prev.filter((d) => d !== dataset)
        : [...prev, dataset]
    );
  };

  return (
    <div className="w-screen h-screen flex items-center justify-center bg-gradient-to-br from-blue-200 via-blue-50 to-indigo-300">

      <div className="bg-gray-100 p-10 rounded-2xl shadow-xl w-[480px] text-center">

        <h2 className="text-lg font-semibold mb-6">
          QuickBooks - Excel Online Integration
        </h2>

        <div className="flex justify-center items-center gap-3 mb-4">
          <img src={qbLogo} className="w-12" />
          <img src={arrow} className="w-6" />
          <img src={excelLogo} className="w-12" />
        </div>

        <input
          value={realmId}
          readOnly
          className="w-full p-3 border mb-3 text-center bg-gray-200"
        />

        <textarea
          placeholder="Paste Excel Web Link"
          value={excelLink}
          onChange={(e) => setExcelLink(e.target.value)}
          className="w-full p-3 border mb-3"
        />

        <div className="text-left bg-white border rounded-lg p-4 mb-4">
          <div className="font-semibold text-sm mb-3">
            Select datasets to sync
          </div>

          <div className="grid grid-cols-2 gap-2">
            {DATASET_OPTIONS.map((dataset) => (
              <label key={dataset} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={datasets.includes(dataset)}
                  onChange={() => toggleDataset(dataset)}
                />
                {dataset}
              </label>
            ))}
          </div>
        </div>

        <button
          onClick={connectMicrosoft}
          className="w-full py-3 bg-green-600 text-white rounded-lg"
        >
          Connect Microsoft Account
        </button>

        <div className="mt-6 text-xs text-gray-500">
          QBO - Excel Custom Integration <br />
          Powered by: JF Operating Systems <br />
          © {new Date().getFullYear()} All Rights Reserved
        </div>

      </div>

      {/* 🔥 KEEP MODAL */}
      {progress && <ProgressModal progress={progress} />}

    </div>
  );
}