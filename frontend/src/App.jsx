import { useEffect, useState } from "react";

import ConnectQBO from "./components/ConnectQBO";
import SyncForm from "./components/SyncForm";
import SyncSuccess from "./components/SyncSuccess";
import SyncFailed from "./components/SyncFailed";

function App() {

  const [realmId, setRealmId] = useState(null);
  const [page, setPage] = useState("connect");

  useEffect(() => {

    const params = new URLSearchParams(window.location.search);

    const rid = params.get("realmId");
    const p = params.get("page");

    if (p === "success") {
      setPage("success");
      return;
    }

    if (p === "failed") {
      setPage("failed");
      return;
    }

    if (rid) {
      setRealmId(rid);
      setPage("sync");
      return;
    }

    setPage("connect");

  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-indigo-50 to-slate-50">

      {page === "connect" && <ConnectQBO />}

      {page === "sync" && <SyncForm realmId={realmId} />}

      {page === "success" && <SyncSuccess />}

      {page === "failed" && <SyncFailed />}

    </div>
  );
}

export default App;