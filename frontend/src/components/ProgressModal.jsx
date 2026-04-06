export default function ProgressModal({ progress }) {

  const total = progress?.datasets?.length || 0;
  const doneCount = progress?.datasets?.filter(d => d.status === "done").length || 0;
  const percent = total ? Math.floor((doneCount / total) * 100) : 0;

  /*
  ========================================
  CURRENT DATASET
  ========================================
  */
  const currentDataset =
    progress?.datasets?.find(d => d.status === "running")?.name;

  /*
  ========================================
  STATUS MESSAGE
  ========================================
  */
  let statusMessage = "Processing datasets";

  if (progress?.status === "completed") {
    statusMessage = "Sync completed successfully";
  }

  if (progress?.status === "failed") {
    statusMessage = "Sync failed. Please review errors.";
  }

  /*
  ========================================
  ANIMATED DOTS
  ========================================
  */
  const AnimatedDots = () => (
    <span className="inline-flex ml-1">
      <span className="animate-bounce mx-[1px]">.</span>
      <span className="animate-bounce mx-[1px] [animation-delay:0.2s]">.</span>
      <span className="animate-bounce mx-[1px] [animation-delay:0.4s]">.</span>
    </span>
  );

  /*
  ========================================
  STATUS RENDER
  ========================================
  */
  const renderStatus = (status) => {

    if (status === "pending") {
      return (
        <span className="text-gray-500 flex items-center gap-1">
          Checking <AnimatedDots />
        </span>
      );
    }

    if (status === "running") {
      return (
        <span className="text-blue-600 flex items-center gap-2">
          <span className="w-3 h-3 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></span>
          Syncing
        </span>
      );
    }

    if (status === "done") {
      return <span className="text-green-600">✔ Completed</span>;
    }

    if (status === "failed") {
      return <span className="text-red-500">✖ Failed</span>;
    }

    return null;
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="bg-white p-6 rounded-xl w-[420px] shadow-xl">

        {/* TITLE */}
        <div className="text-lg font-semibold mb-2 text-center">
          Sync Progress
        </div>

        {/* % */}
        <div className="text-center text-sm text-gray-600 mb-3">
          {percent}% completed
        </div>

        {/* CURRENT */}
        {currentDataset && (
          <div className="text-center text-xs text-blue-600 mb-3 flex items-center justify-center gap-2">
            <span className="w-3 h-3 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></span>
            Syncing: <strong>{currentDataset}</strong>
          </div>
        )}

        {/* LIST */}
        <div className="space-y-2 max-h-[180px] overflow-y-auto">
          {progress?.datasets?.map((d) => (
            <div key={d.name} className="flex justify-between text-sm">
              <span>{d.name}</span>
              {renderStatus(d.status)}
            </div>
          ))}
        </div>

        {/* BAR */}
        <div className="mt-4 w-full bg-gray-200 h-2 rounded-full">
          <div
            className={`h-2 rounded-full transition-all ${
              progress?.status === "failed"
                ? "bg-red-500"
                : "bg-green-500"
            }`}
            style={{ width: `${percent}%` }}
          />
        </div>

        {/* STATUS */}
        <div className="mt-3 text-xs text-gray-600 text-center">
          {statusMessage}
          {progress?.status === "running" && <AnimatedDots />}
        </div>

        {/* ERROR */}
        {progress?.error && (
          <div className="mt-3 text-xs text-red-500 text-center break-words">
            {progress.error}
          </div>
        )}

      </div>
    </div>
  );
}