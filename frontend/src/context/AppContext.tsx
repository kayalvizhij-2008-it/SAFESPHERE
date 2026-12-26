import React, { createContext, useContext, useState, useEffect } from "react";
import * as api from "../lib/api";

interface Ctx {
  facility: string; setFacility: (v: string) => void;
  site: string; setSite: (v: string) => void;
  camera: string; setCamera: (v: string) => void;
  facilities: any[]; sites: any[]; cameras: any[];
  kpis: any; risk: any; settings: any; demoMode: boolean;
  refresh: () => void;
  lastEvent: any;
}
const C = createContext<Ctx>({} as Ctx);
export const useApp = () => useContext(C);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [facility, setFacility] = useState("FAC-01");
  const [site, setSite] = useState("SITE-01");
  const [camera, setCamera] = useState("CAM-01");
  const [facilities, setFacilities] = useState<any[]>([]);
  const [sites, setSites] = useState<any[]>([]);
  const [cameras, setCameras] = useState<any[]>([]);
  const [kpis, setKpis] = useState<any>(null);
  const [risk, setRisk] = useState<any>(null);
  const [settings, setSettings] = useState<any>({});
  const [lastEvent, setLastEvent] = useState<any>(null);

  const load = async () => {
    try {
      const [f, s, c, k, r, st] = await Promise.all([
        api.get("/facilities"),
        api.get(`/sites?facilityId=${facility}`),
        api.get(`/cameras?siteId=${site}`),
        api.get("/kpis"),
        api.get("/risk"),
        api.get("/settings"),
      ]);
      setFacilities(f); setSites(s); setCameras(c); setKpis(k); setRisk(r); setSettings(st || {});
    } catch (e) { console.error(e); }
  };
  useEffect(() => { load(); }, [facility, site]);
  useEffect(() => { const t = setInterval(load, 15000); return () => clearInterval(t); }, [facility, site]);

  useEffect(() => {
    let ws: WebSocket | null = null;
    try {
      const apiBase = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, "") || "";
      let wsUrl = "";
      if (apiBase) {
        try {
          const u = new URL(apiBase);
          const wsProto = u.protocol === "https:" ? "wss:" : "ws:";
          wsUrl = `${wsProto}//${u.host}/ws/alerts`;
        } catch {
          wsUrl = `${window.location.protocol === "https:" ? "wss:" : "ws:"}//${window.location.host}/ws/alerts`;
        }
      } else {
        wsUrl = `${window.location.protocol === "https:" ? "wss:" : "ws:"}//${window.location.host}/ws/alerts`;
      }
      ws = new WebSocket(wsUrl);
      ws.onmessage = (ev) => {
        try {
          const data = JSON.parse(ev.data);
          setLastEvent(data);
          if (data?.type !== "video_session") load();
        } catch { /* ignore */ }
      };
    } catch (e) { console.error(e); }
    return () => { if (ws) ws.close(); };
  }, [facility, site]);

  const demoMode = settings?.demo_mode === true || settings?.demo_mode === "true" || settings?.demo_mode === undefined;

  return (
    <C.Provider value={{ facility, setFacility, site, setSite, camera, setCamera, facilities, sites, cameras, kpis, risk, settings, demoMode, refresh: load, lastEvent }}>
      {children}
    </C.Provider>
  );
}
