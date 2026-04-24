import { useEffect, useState } from "react";

import ConnectQBO from "./components/ConnectQBO";
import SyncForm from "./components/SyncForm";
import SyncSuccess from "./components/SyncSuccess";
import SyncFailed from "./components/SyncFailed";

// ✅ NEW
import LoginPage from "./pages/LoginPage";

function App() {
  const [realmId, setRealmId] = useState(null);
  const [page, setPage] = useState("connect");

  // ✅ NEW AUTH STATE
  const [isAuthed, setIsAuthed] = useState(null); // null = checking

  // =====================================
  // CHECK SESSION FIRST
  // =====================================
  useEffect(() => {
    const checkSession = async () => {
      try {
        const res = await fetch("/api/auth/session", {
          credentials: "include",
        });

        const data = await res.json();

        if (data.success && data.user) {
          setIsAuthed(true);
        } else {
          setIsAuthed(false);
        }
      } catch (err) {
        console.error("Session check failed:", err);
        setIsAuthed(false);
      }
    };

    checkSession();
  }, []);

  // =====================================
  // EXISTING LOGIC (UNCHANGED)
  // =====================================
  useEffect(() => {
    if (!isAuthed) return; // wait until authenticated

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
  }, [isAuthed]);

  // =====================================
  // LOADING STATE
  // =====================================
  if (isAuthed === null) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-gray-500">Loading...</div>
      </div>
    );
  }

  // =====================================
  // NOT AUTHENTICATED → SHOW LOGIN
  // =====================================
  if (!isAuthed) {
    return <LoginPage onLoginSuccess={() => setIsAuthed(true)} />;
  }

  // =====================================
  // AUTHENTICATED → ORIGINAL APP
  // =====================================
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