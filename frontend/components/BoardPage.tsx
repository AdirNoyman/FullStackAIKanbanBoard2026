"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getToken, clearToken } from "@/lib/auth";
import Board from "./Board";
import AISidebar from "./AISidebar";

export default function BoardPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [highlightedIds, setHighlightedIds] = useState<Set<number>>(new Set());
  const [boardRefreshKey, setBoardRefreshKey] = useState(0);

  useEffect(() => {
    if (!getToken()) {
      router.replace("/login");
    } else {
      setReady(true);
    }
  }, [router]);

  const handleLogout = () => {
    clearToken();
    router.replace("/login");
  };

  const handleBoardUpdate = (changedIds: number[]) => {
    setBoardRefreshKey((k) => k + 1);
    if (changedIds.length > 0) {
      const ids = new Set(changedIds);
      setHighlightedIds(ids);
      setTimeout(() => setHighlightedIds(new Set()), 2000);
    }
  };

  if (!ready) return null;

  return (
    <div className={`main-with-sidebar${sidebarOpen ? " sidebar-open" : ""}`}>
      <Board
        key={boardRefreshKey}
        onLogout={handleLogout}
        highlightedCardIds={highlightedIds}
        onOpenAI={() => setSidebarOpen(true)}
      />

      {!sidebarOpen && (
        <button className="ai-sidebar-toggle" onClick={() => setSidebarOpen(true)}>
          PM Assistant
        </button>
      )}

      <AISidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onBoardUpdate={handleBoardUpdate}
      />
    </div>
  );
}
