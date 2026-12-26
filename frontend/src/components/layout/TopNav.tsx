import React from "react";
import { useApp } from "../../context/AppContext";
import { Bell, Search, Clock } from "lucide-react";

export default function TopNav() {
  const { facility, setFacility, site, setSite, camera, setCamera, facilities, sites, cameras, kpis } = useApp();
  const [now, setNow] = React.useState(new Date());
  React.useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t); }, []);
  return (
    <header className="h-16 border-b border-gold/10 glass-strong flex items-center justify-between px-6">
      <div className="flex items-center gap-3">
        <select value={facility} onChange={(e) => setFacility(e.target.value)} className="bg-graphite/60 border border-white/10 rounded px-2 py-1 text-sm">
          {facilities.map((f: any) => <option key={f.id} value={f.id}>{f.name}</option>)}
        </select>
        <select value={site} onChange={(e) => setSite(e.target.value)} className="bg-graphite/60 border border-white/10 rounded px-2 py-1 text-sm">
          {sites.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <select value={camera} onChange={(e) => setCamera(e.target.value)} className="bg-graphite/60 border border-white/10 rounded px-2 py-1 text-sm">
          {cameras.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2 text-xs text-steel">
          <span className={`w-2 h-2 rounded-full ${kpis?.overallStatus === "safe" ? "bg-emerald-400" : kpis?.overallStatus === "critical" ? "bg-critical" : "bg-amber"} pulse-amber`} />
          {kpis?.overallStatus?.toUpperCase() || "—"}
        </div>
        <div className="text-xs text-steel flex items-center gap-1"><Clock size={12} /> {now.toLocaleTimeString()}</div>
        <button className="relative p-2 rounded hover:bg-white/5"><Bell size={16} /><span className="absolute top-1 right-1 w-2 h-2 bg-critical rounded-full" /></button>
        <div className="w-8 h-8 rounded-full bg-amber/20 border border-amber/40 flex items-center justify-center text-xs font-bold">RK</div>
      </div>
    </header>
  );
}
