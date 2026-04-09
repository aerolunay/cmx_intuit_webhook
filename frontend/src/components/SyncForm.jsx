import { useState, useEffect, useRef, useMemo } from "react";

import qbLogo from "../assets/quickBooksLogo.png";
import excelLogo from "../assets/excelOnlineLogo.png";
import arrow from "../assets/syncArrowGreen.png";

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

    window.history.replaceState({}, "", window.location.pathname);
  }, []);

  /*
  ========================================
  START SYNC
  ========================================
  */
  const startSync = async (realmId, datasets) => {

    setProgress({
      status: "starting",
      datasets: datasets.map(d => ({
        name: d,
        status: "pending"
      }))
    });

    await fetch("/api/saas/sync-start/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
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

        if ((data.status || "").toLowerCase().includes("complete")) {
          clearInterval(pollingRef.current);

          setTimeout(() => {
            window.location.href = "/?page=success";
          }, 2000);
        }

        if ((data.status || "").toLowerCase().includes("fail")) {
          clearInterval(pollingRef.current);

          setTimeout(() => {
            window.location.href = `/?page=failed&message=${encodeURIComponent(data.error || "Sync failed")}`;
          }, 2000);
        }

      } catch (err) {
        clearInterval(pollingRef.current);
        console.error("Polling failed:", err);
      }
    }, 800);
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

    // 🔥 MUST HIT BACKEND
    window.location.href = `${process.env.APP_BASE_URL}/auth/excel?${params.toString()}`;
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

  /*
  ========================================
  CALCULATIONS
  ========================================
  */
  const percent = useMemo(() => {
    if (!progress?.datasets?.length) return 0;

    const total = progress.datasets.length;
    const completed = progress.datasets.filter(d =>
      (d.status || "").toLowerCase().includes("complete")
    ).length;

    return Math.round((completed / total) * 100);
  }, [progress]);

  const currentDataset = useMemo(() => {
    return progress?.datasets?.find(d =>
      (d.status || "").toLowerCase().includes("running")
    )?.name;
  }, [progress]);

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

      {/* ======================================== */}
      {/* 🔥 INLINE PROGRESS MODAL */}
      {/* ======================================== */}
      {progress && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white p-6 rounded-xl w-[420px] shadow-xl">

            <div className="text-lg font-semibold text-center mb-2 text-blue-900">
              Sync Progress
            </div>

            <div className="text-center text-sm text-gray-600 mb-3">
              {percent}% completed
            </div>

            {currentDataset && (
              <div className="text-center text-blue-600 text-sm mb-3 flex justify-center items-center gap-2">
                <span className="w-3 h-3 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></span>
                Syncing: <strong>{currentDataset}</strong>
              </div>
            )}

            {/* DATASETS */}
            <div className="space-y-2 max-h-[180px] overflow-y-auto">
              {progress.datasets?.map((d) => {
                const status = (d.status || "").toLowerCase();

                let label = "Checking...";
                let color = "text-gray-500";

                if (status.includes("running")) {
                  label = "Syncing";
                  color = "text-blue-600";
                }
                if (status.includes("complete")) {
                  label = "Completed";
                  color = "text-green-600 font-semibold";
                }
                if (status.includes("fail")) {
                  label = "Failed";
                  color = "text-red-500";
                }

                return (
                  <div key={d.name} className="flex justify-between text-sm">
                    <span>{d.name}</span>
                    <span className={color}>{label}</span>
                  </div>
                );
              })}
            </div>

            {/* PROGRESS BAR */}
            <div className="mt-4 w-full bg-gray-200 h-2 rounded-full overflow-hidden">
              <div
                className="h-2 bg-blue-500 transition-all duration-500"
                style={{ width: `${percent}%` }}
              />
            </div>

            <div className="mt-3 text-xs text-gray-600 text-center">
              Processing datasets...
            </div>

          </div>
        </div>
      )}

    </div>
  );
}