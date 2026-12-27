import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { Bell, Clock, Menu, Radio, Clapperboard, LogOut } from "lucide-react";
import { useApp } from "../../context/AppContext";
import { useAnalysis } from "../../context/AnalysisContext";
import { useAuth, ROLE_LABEL } from "../../context/AuthContext";
import { DemoTag } from "../ui";

export default function TopNav({ onMenu }: { onMenu: () => void }) {
  const { facility, setFacility, site, setSite, camera, setCamera, facilities, sites, cameras, kpis, demoMode } = useApp();
  const { mode, setMode, active } = useAnalysis();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const initials = (user?.name || "SS").split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  const [now, setNow] = React.useState(new Date());
  React.useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const chooseVideo = () => {
    setMode("video");
    if (active?.status !== "completed") navigate("/video-intelligence");
  };

  const statusColor =
    kpis?.overallStatus === "safe" ? "bg-success" : kpis?.overallStatus === "critical" ? "bg-critical" : "bg-amber";

  return (
    <header
      className="h-16 shrink-0 sticky top-0 z-30 flex items-center justify-between gap-3 px-4 md:px-6 border-b border-gold/10"
      style={{ background: "rgba(9,10,13,0.72)", backdropFilter: "blur(18px) saturate(1.2)", WebkitBackdropFilter: "blur(18px) saturate(1.2)" }}
    >
      <div className="flex items-center gap-2 min-w-0">
        <button type="button" onClick={onMenu} className="md:hidden p-2 -ml-1 rounded-control text-silver hover:text-ivory hover:bg-white/5" aria-label="Open navigation">
          <Menu size={18} />
        </button>
        <div className="hidden 2xl:flex items-center gap-2 min-w-0">
          <select value={facility} onChange={(e) => setFacility(e.target.value)} className="field !w-auto !py-1.5 !px-2.5 !text-xs max-w-[150px]" aria-label="Facility">
            {facilities.map((f: any) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
          <select value={site} onChange={(e) => setSite(e.target.value)} className="field !w-auto !py-1.5 !px-2.5 !text-xs max-w-[150px] hidden lg:block" aria-label="Site">
            {sites.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <select value={camera} onChange={(e) => setCamera(e.target.value)} className="field !w-auto !py-1.5 !px-2.5 !text-xs max-w-[150px] hidden xl:block" aria-label="Camera">
            {cameras.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
      </div>

      <div className="flex items-center gap-2 md:gap-3 shrink-0">
        {demoMode && <DemoTag title="Facility records in this build come from seeded demonstration data. Values that are measured live (such as video analysis) are labelled separately." />}

        <div className="flex items-center rounded-control border border-white/10 bg-obsidian/60 p-0.5" role="group" aria-label="Analysis mode">
          <button
            type="button"
            onClick={() => setMode("live")}
            aria-pressed={mode === "live"}
            title="LIVE FACILITY MODE"
            className={`flex items-center gap-1.5 rounded-[8px] px-2.5 py-1.5 text-[10px] font-semibold tracking-[0.08em] transition-colors ${
              mode === "live" ? "bg-amber/15 text-amber border border-amber/35" : "text-silver hover:text-ivory border border-transparent"
            }`}
          >
            <Radio size={12} />
            <span className="hidden xl:inline">LIVE FACILITY MODE</span>
            <span className="xl:hidden">Live</span>
          </button>
          <button
            type="button"
            onClick={chooseVideo}
            aria-pressed={mode === "video"}
            title="VIDEO ANALYSIS MODE"
            className={`flex items-center gap-1.5 rounded-[8px] px-2.5 py-1.5 text-[10px] font-semibold tracking-[0.08em] transition-colors ${
              mode === "video" ? "bg-gold/15 text-gold border border-gold/35" : "text-silver hover:text-ivory border border-transparent"
            }`}
          >
            <Clapperboard size={12} />
            <span className="hidden xl:inline">VIDEO ANALYSIS MODE</span>
            <span className="xl:hidden">Video</span>
          </button>
        </div>

        <div className="hidden lg:flex items-center gap-2 text-xs text-silver" title="Facility status from the current dataset">
          <span className={`w-2 h-2 rounded-full ${statusColor} pulse-gold`} />
          <span className="tracking-[0.12em] text-[10px] font-semibold">{kpis?.overallStatus?.toUpperCase() || "—"}</span>
        </div>
        <div className="hidden md:flex text-[11px] text-silver items-center gap-1.5 tnum">
          <Clock size={12} className="text-gold/80" />
          {now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
        </div>
        <Link to="/app/incidents" className="relative p-2 rounded-control hover:bg-white/5 text-silver hover:text-ivory transition-colors" aria-label="Open incidents">
          <Bell size={16} />
        </Link>
        <Link to="/app/settings" className="hidden xl:flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-control border border-white/10 hover:border-gold/35 transition-colors" title={`${user?.name || "User"} · ${ROLE_LABEL[user?.role || ""] || user?.role || ""}`}>
          <span className="w-7 h-7 rounded-full bg-gradient-to-br from-gold/35 to-orange/20 border border-gold/45 flex items-center justify-center text-[10px] font-bold text-ivory">{initials}</span>
          <span className="text-left leading-tight">
            <span className="block text-[11px] text-ivory max-w-[110px] truncate">{user?.name || "Signed in"}</span>
            <span className="block text-[9px] text-silver uppercase tracking-wider">{ROLE_LABEL[user?.role || ""] || user?.role || ""}</span>
          </span>
        </Link>
        <button type="button" onClick={() => { logout(); navigate("/"); }} className="p-2 rounded-control hover:bg-white/5 text-silver hover:text-ivory transition-colors" aria-label="Sign out" title="Sign out">
          <LogOut size={16} />
        </button>
      </div>
    </header>
  );
}
