import React from "react";
import { NavLink } from "react-router-dom";
import {
  LayoutDashboard, Box, Video, Clapperboard, Shield, AlertTriangle, Cpu, TrendingUp,
  FileText, BarChart3, ClipboardList, Users, MessageSquare, Settings, ChevronLeft, ChevronRight, FileBarChart, X, Gauge,
} from "lucide-react";
import { useAnalysis } from "../../context/AnalysisContext";

const items = [
  { to: "/app/command", label: "Command Center", icon: LayoutDashboard },
  { to: "/app/twin", label: "Digital Twin", icon: Box },
  { to: "/app/monitoring", label: "Live Monitoring", icon: Video },
  { to: "/video-intelligence", label: "Video Intelligence", icon: Clapperboard },
  { to: "/app/ppe", label: "PPE Intelligence", icon: Shield },
  { to: "/app/zones", label: "Restricted Zones", icon: AlertTriangle },
  { to: "/app/proximity", label: "Machine Proximity", icon: Cpu },
  { to: "/app/risk", label: "Predictive Risk", icon: TrendingUp },
  { to: "/app/incidents", label: "Incident Intelligence", icon: FileText },
  { to: "/app/analytics", label: "Safety Analytics", icon: BarChart3 },
  { to: "/app/metrics", label: "Model Metrics", icon: Gauge },
  { to: "/app/compliance", label: "Compliance Center", icon: ClipboardList },
  { to: "/app/workforce", label: "Workforce Safety", icon: Users },
  { to: "/app/reports", label: "Reports", icon: FileBarChart },
  { to: "/app/copilot", label: "AI Copilot", icon: MessageSquare },
  { to: "/app/settings", label: "Settings", icon: Settings },
];

function Logo({ collapsed }: { collapsed: boolean }) {
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <span className="relative grid place-items-center w-9 h-9 rounded-[11px] border border-gold/45 bg-gradient-to-br from-gold/25 to-amber/5 shadow-glow shrink-0">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">
          <path d="M12 2.6 19.5 5.5v6c0 4.8-3 8.6-7.5 10.5C7.5 20.1 4.5 16.3 4.5 11.5v-6L12 2.6Z" stroke="#E8C88E" strokeWidth="1.7" strokeLinejoin="round" fill="rgba(216,178,106,0.12)" />
          <path d="M13 6.6 8.3 12.8h3.2l-.7 4.6 4.9-6.8h-3.2l.5-4Z" fill="#F1D3A0" />
        </svg>
        <span className="absolute -inset-1 rounded-[14px] border border-gold/10" />
      </span>
      {!collapsed && (
        <div className="min-w-0">
          <div className="font-display font-bold text-[15px] leading-tight tracking-tight whitespace-nowrap">SafeSphere <span className="text-gold">AI</span></div>
          <div className="text-[9.5px] tracking-[0.16em] text-silver uppercase">Industrial Safety</div>
        </div>
      )}
    </div>
  );
}

export default function Sidebar({ collapsed, setCollapsed, mobileOpen, setMobileOpen }: {
  collapsed: boolean; setCollapsed: (b: boolean) => void; mobileOpen: boolean; setMobileOpen: (b: boolean) => void;
}) {
  const { mode } = useAnalysis();
  return (
    <aside
      className={`glass-strong !rounded-none border-y-0 border-l-0 border-r border-gold/15 flex flex-col fixed md:sticky top-0 left-0 z-50 h-screen shrink-0 transition-[width,transform] duration-300 ${
        mobileOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
      } ${collapsed ? "w-60 md:w-[72px]" : "w-60"}`}
      aria-label="Main navigation"
    >
      <div className={`flex items-center h-16 px-4 border-b border-white/[0.06] shrink-0 ${collapsed ? "md:justify-center md:px-2" : "justify-between"}`}>
        <Logo collapsed={collapsed} />
        <button type="button" onClick={() => setMobileOpen(false)} className="md:hidden p-1.5 rounded-control text-silver hover:text-ivory hover:bg-white/5" aria-label="Close navigation">
          <X size={16} />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto overflow-x-hidden scrollbar-thin py-3 px-2.5">
        {!collapsed && <div className="px-2 pb-2 text-[9.5px] font-semibold tracking-[0.2em] text-silver/60 uppercase">Workspace</div>}
        <div className="space-y-1">
          {items.map((it) => (
            <NavLink
              key={it.to}
              to={it.to}
              title={collapsed ? it.label : undefined}
              className={({ isActive }) =>
                `relative flex items-center gap-2.5 rounded-control text-[13px] font-medium transition-colors duration-200 h-10 ${
                  collapsed ? "md:justify-center md:px-0 px-3" : "px-3"
                } ${
                  isActive
                    ? "text-gold bg-gradient-to-r from-gold/[0.18] to-gold/[0.03] border border-gold/25 shadow-[inset_0_1px_0_rgba(244,239,230,0.06)]"
                    : "text-ivory/65 border border-transparent hover:text-ivory hover:bg-white/[0.045]"
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-r-full bg-gold shadow-[0_0_10px_rgba(216,178,106,0.8)]" />}
                  <it.icon size={17} className="shrink-0" />
                  {(!collapsed || true) && <span className={`truncate ${collapsed ? "md:hidden" : ""}`}>{it.label}</span>}
                  {it.badge && !collapsed && <span className="ml-auto text-[9px] font-bold tracking-wider px-1.5 py-0.5 rounded-pill border border-gold/35 text-gold bg-gold/10">{it.badge}</span>}
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>

      <div className="p-3 border-t border-white/[0.06] shrink-0">
        {!collapsed && (
          <div className="mb-2.5 px-2.5 py-2 rounded-control bg-white/[0.03] border border-white/[0.06] flex items-center gap-2">
            <span className={`w-1.5 h-1.5 rounded-full ${mode === "video" ? "bg-gold" : "bg-amber"}`} />
            <span className="text-[10px] tracking-[0.14em] uppercase text-silver">{mode === "video" ? "Video analysis mode" : "Live facility mode"}</span>
          </div>
        )}
        <button
          type="button"
          onClick={() => setCollapsed(!collapsed)}
          className="hidden md:flex items-center justify-center w-full h-9 rounded-control bg-white/[0.04] hover:bg-white/[0.08] text-silver hover:text-ivory transition-colors"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <ChevronRight size={16} /> : <span className="flex items-center gap-2 text-xs"><ChevronLeft size={15} /> Collapse</span>}
        </button>
      </div>
    </aside>
  );
}
