import { useMemo } from "react";

const STATUS = {
  STARTING: "starting",
  PENDING: "pending",
  RUNNING: "running",
  COMPLETE: "complete",
  COMPLETED: "completed",
  FAILED: "failed",
};

function normalizeStatus(value) {
  return String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z]/g, "");
}

function getDatasetMeta(statusRaw) {
  const status = normalizeStatus(statusRaw);

  if (status === STATUS.COMPLETE || status === STATUS.COMPLETED) {
    return {
      label: "Completed",
      chipClass: "bg-green-100 text-green-700 border border-green-200",
      rowClass: "border-green-200 bg-green-50/60",
      iconType: "done",
    };
  }

  if (status === STATUS.FAILED) {
    return {
      label: "Failed",
      chipClass: "bg-red-100 text-red-700 border border-red-200",
      rowClass: "border-red-200 bg-red-50/60",
      iconType: "failed",
    };
  }

  if (status === STATUS.RUNNING) {
    return {
      label: "Syncing",
      chipClass: "bg-blue-100 text-blue-700 border border-blue-200",
      rowClass: "border-blue-200 bg-blue-50/60 ring-1 ring-blue-200",
      iconType: "running",
    };
  }

  if (status === STATUS.STARTING) {
    return {
      label: "Starting",
      chipClass: "bg-amber-100 text-amber-700 border border-amber-200",
      rowClass: "border-amber-200 bg-amber-50/60",
      iconType: "starting",
    };
  }

  return {
    label: "Waiting",
    chipClass: "bg-gray-100 text-gray-600 border border-gray-200",
    rowClass: "border-gray-200 bg-white",
    iconType: "pending",
  };
}

export default function ProgressModal({ progress, onClose }) {
  if (!progress) return null;

  const globalStatus = normalizeStatus(progress.status);
  const isComplete = globalStatus === STATUS.COMPLETED;
  const isFailed = globalStatus === STATUS.FAILED;

  const datasets = useMemo(() => {
    return (progress.datasets || []).map((d, index) => {
      const meta = getDatasetMeta(d.status);
      return {
        key: `${d.name}-${index}`,
        name: d.name,
        status: normalizeStatus(d.status),
        error: d.error,
        ...meta,
      };
    });
  }, [progress.datasets]);

  const summaryText = useMemo(() => {
    if (isComplete) return "Sync completed successfully.";
    if (isFailed) return "Sync failed. Please review the error below.";
    if (progress.currentDataset) return `Syncing ${progress.currentDataset}...`;
    if (globalStatus === STATUS.STARTING) return "Preparing sync...";
    return "Processing datasets...";
  }, [isComplete, isFailed, progress.currentDataset, globalStatus]);

  return (
    <div className="fixed inset-0 z-[100] bg-black/45 backdrop-blur-[2px] flex items-center justify-center px-4">
      <div className="w-full max-w-xl rounded-3xl bg-white shadow-2xl border border-slate-200 overflow-hidden">

        {/* HEADER */}
        <div className="px-6 py-5 border-b border-slate-200 bg-gradient-to-r from-slate-50 to-white">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-3xl font-semibold text-red-700">
                Sync Progress
              </h2>
            </div>

            {(isComplete || isFailed) && onClose && (
              <button
                onClick={onClose}
                className="px-3 py-2 text-sm rounded-xl border border-slate-300 text-slate-600 hover:bg-slate-50"
              >
                Close
              </button>
            )}
          </div>

          {/* CURRENT DATASET */}
          {progress.currentDataset && !isComplete && !isFailed && (
            <div className="mt-5 text-sm text-blue-700 flex items-center justify-center gap-3">
              <span className="w-4 h-4 rounded-full border-2 border-blue-600 border-t-transparent animate-spin" />
              <span>
                Syncing: <strong>{progress.currentDataset}</strong>
              </span>
            </div>
          )}

          {/* STATUS TEXT */}
          <div className="mt-4 text-sm text-slate-600 text-center">
            {summaryText}
          </div>
        </div>

        {/* DATASET LIST */}
        <div className="px-6 py-5">
          <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
            {datasets.map((d) => (
              <div
                key={d.key}
                className={`rounded-2xl border p-4 transition-all ${d.rowClass}`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-base font-semibold text-slate-800 truncate">
                      {d.name}
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      {d.label}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {d.iconType === "running" ? (
                      <span className="w-4 h-4 rounded-full border-2 border-blue-600 border-t-transparent animate-spin" />
                    ) : d.iconType === "done" ? (
                      <span className="w-5 h-5 rounded-full bg-green-600 text-white flex items-center justify-center text-xs font-bold">
                        ✓
                      </span>
                    ) : d.iconType === "failed" ? (
                      <span className="w-5 h-5 rounded-full bg-red-600 text-white flex items-center justify-center text-xs font-bold">
                        ✕
                      </span>
                    ) : (
                      <span className="w-5 h-5 rounded-full bg-slate-300 text-slate-700 flex items-center justify-center text-xs font-bold">
                        •
                      </span>
                    )}

                    <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${d.chipClass}`}>
                      {d.label}
                    </span>
                  </div>
                </div>

                {d.error && (
                  <div className="mt-2 text-xs text-red-600 break-words">
                    {d.error}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* GLOBAL ERROR */}
          {progress.error && (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 break-words">
              {progress.error}
            </div>
          )}
        </div>

      </div>
    </div>
  );
}