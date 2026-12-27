import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import * as api from "../lib/api";

export type AnalysisMode = "live" | "video";

interface Ctx {
  mode: AnalysisMode;
  setMode: (m: AnalysisMode) => void;
  sessions: any[];
  loadingSessions: boolean;
  refreshSessions: () => Promise<any[]>;
  activeId: string | null;
  active: any | null;
  selectSession: (id: string | null) => Promise<void>;
  refreshActive: () => Promise<void>;
  startAnalysis: (id: string) => Promise<void>;
  importUpload: (file: File, onProgress?: (pct: number) => void) => Promise<any>;
  importLibrary: (clipId: string) => Promise<any>;
  importUrl: (url: string) => Promise<any>;
  deleteSession: (id: string) => Promise<void>;
  reviewEvent: (sid: string, eid: string, status: string, note?: string) => Promise<void>;
  compare: string[];
  toggleCompare: (id: string) => void;
  clearCompare: () => void;
}

const C = createContext<Ctx>({} as Ctx);
export const useAnalysis = () => useContext(C);

const LS_ACTIVE = "safesphere.activeSession";
const LS_MODE = "safesphere.analysisMode";

export function AnalysisProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<AnalysisMode>(() => {
    const saved = typeof localStorage !== "undefined" ? localStorage.getItem(LS_MODE) : null;
    return saved === "video" ? "video" : "live";
  });
  const [sessions, setSessions] = useState<any[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(() => {
    const saved = typeof localStorage !== "undefined" ? localStorage.getItem(LS_ACTIVE) : null;
    return saved || null;
  });
  const [active, setActive] = useState<any | null>(null);
  const [compare, setCompare] = useState<string[]>([]);
  const activeIdRef = useRef<string | null>(activeId);
  activeIdRef.current = activeId;

  const setMode = useCallback((m: AnalysisMode) => {
    setModeState(m);
    try { localStorage.setItem(LS_MODE, m); } catch { /* ignore */ }
  }, []);

  const loadActive = useCallback(async (id: string | null) => {
    if (!id) { setActive(null); return; }
    try {
      const data = await api.get(`/video-analysis/sessions/${id}`);
      if (activeIdRef.current === id) setActive(data);
    } catch {
      if (activeIdRef.current === id) { setActive(null); setActiveId(null); }
    }
  }, []);

  const refreshSessions = useCallback(async () => {
    try {
      const list = await api.get("/video-analysis/sessions");
      const arr = Array.isArray(list) ? list : [];
      setSessions(arr);
      if (activeIdRef.current) await loadActive(activeIdRef.current);
      return arr;
    } catch {
      return [];
    } finally {
      setLoadingSessions(false);
    }
  }, [loadActive]);

  const refreshActive = useCallback(async () => {
    if (activeIdRef.current) await loadActive(activeIdRef.current);
  }, [loadActive]);

  // Initial load + restore selection from localStorage.
  useEffect(() => {
    (async () => {
      const list = await refreshSessions();
      const saved = activeIdRef.current;
      if (saved) {
        const exists = list.some((s: any) => s.id === saved);
        if (exists) {
          await loadActive(saved);
        } else {
          // Session no longer exists (e.g. database reset).
          setActiveId(null);
          activeIdRef.current = null;
          try { localStorage.removeItem(LS_ACTIVE); } catch { /* ignore */ }
          const first = list.find((s: any) => s.status === "completed") || list[0];
          if (first) await selectSession(first.id);
        }
      } else {
        const first = list.find((s: any) => s.status === "completed") || list[0];
        if (first) await selectSession(first.id);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Poll while an analysis is running so progress and results stay current.
  const anyRunning = sessions.some((s) => s.status === "queued" || s.status === "processing") || active?.status === "queued" || active?.status === "processing";
  useEffect(() => {
    if (!anyRunning) return;
    const t = setInterval(() => { refreshSessions(); }, 1100);
    return () => clearInterval(t);
  }, [anyRunning, refreshSessions]);

  const selectSession = useCallback(async (id: string | null) => {
    activeIdRef.current = id;
    setActiveId(id);
    try {
      if (id) localStorage.setItem(LS_ACTIVE, id);
      else localStorage.removeItem(LS_ACTIVE);
    } catch { /* ignore */ }
    if (!id) { setActive(null); return; }
    try {
      const data = await api.get(`/video-analysis/sessions/${id}`);
      setActive(data);
      if (data.status === "completed") setMode("video");
    } catch {
      setActive(null);
    }
  }, [setMode]);

  const startAnalysis = useCallback(async (id: string) => {
    await api.post(`/video-analysis/sessions/${id}/start`);
    activeIdRef.current = id;
    setActiveId(id);
    try { localStorage.setItem(LS_ACTIVE, id); } catch { /* ignore */ }
    setMode("video");
    await refreshSessions();
    await loadActive(id);
  }, [refreshSessions, loadActive, setMode]);

  const importUpload = useCallback(async (file: File, onProgress?: (pct: number) => void) => {
    const fd = new FormData();
    fd.append("file", file, file.name);
    const session = await api.upload("/video-analysis/upload", fd, onProgress);
    await refreshSessions();
    return session;
  }, [refreshSessions]);

  const importLibrary = useCallback(async (clipId: string) => {
    const session = await api.post(`/video-analysis/library/${clipId}/import`);
    await refreshSessions();
    return session;
  }, [refreshSessions]);

  const importUrl = useCallback(async (url: string) => {
    const session = await api.post("/video-analysis/from-url", { url });
    await refreshSessions();
    return session;
  }, [refreshSessions]);

  const deleteSession = useCallback(async (id: string) => {
    await api.del(`/video-analysis/sessions/${id}`);
    setCompare((c) => c.filter((x) => x !== id));
    if (activeIdRef.current === id) {
      activeIdRef.current = null;
      setActiveId(null);
      setActive(null);
      try { localStorage.removeItem(LS_ACTIVE); } catch { /* ignore */ }
    }
    await refreshSessions();
  }, [refreshSessions]);

  const reviewEvent = useCallback(async (sid: string, eid: string, status: string, note?: string) => {
    await api.patch(`/video-analysis/sessions/${sid}/events/${eid}`, { status, note: note || undefined });
    if (activeIdRef.current === sid) await loadActive(sid);
    await refreshSessions();
  }, [loadActive, refreshSessions]);

  const toggleCompare = useCallback((id: string) => {
    setCompare((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length >= 2 ? [c[1], id] : [...c, id]));
  }, []);
  const clearCompare = useCallback(() => setCompare([]), []);

  return (
    <C.Provider
      value={{
        mode, setMode, sessions, loadingSessions, refreshSessions, activeId, active,
        selectSession, refreshActive, startAnalysis, importUpload, importLibrary, importUrl,
        deleteSession, reviewEvent, compare, toggleCompare, clearCompare,
      }}
    >
      {children}
    </C.Provider>
  );
}
