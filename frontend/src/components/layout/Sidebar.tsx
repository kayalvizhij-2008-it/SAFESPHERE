import React from "react";
import { NavLink } from "react-router-dom";
import { LayoutDashboard, Box, Video, Shield, AlertTriangle, Cpu, TrendingUp, FileText, BarChart3, Settings, Users, ClipboardList, MessageSquare, ChevronLeft, ChevronRight } from "lucide-react";

const items = [
  { to: "command", label: "Command Center", icon: LayoutDashboard },
  { to: "twin", label: "Digital Twin", icon: Box },
  { to: "monitoring", label: "Live Monitoring", icon: Video },
  { to: "ppe", label: "PPE Intelligence", icon: Shield },
  { to: "zones", label: "Restricted Zones", icon: AlertTriangle },
  { to: "proximity", label: "Machine Proximity", icon: Cpu },
  { to: "risk", label: "Predictive Risk", icon: TrendingUp },
  { to: "incidents", label: "Incident Intelligence", icon: FileText },
  { to: "analytics", label: "Safety Analytics", icon: BarChart3 },
  { to: "compliance", label: "Compliance Center", icon: ClipboardList },
  { to: "workforce", label: "Workforce Safety", icon: Users },
  { to: "reports", label: "Reports", icon: FileText },
  { to: "copilot", label: "AI Copilot", icon: MessageSquare },
  { to: "settings", label: "Settings", icon: Settings },
];

export default function Sidebar({ collapsed, setCollapsed }: { collapsed: boolean; setCollapsed: (b: boolean) => void }) {
  return (
    <aside className={`h-screen sticky top-0 glass-strong border-r border-gold/10 flex flex-col transition-all ${collapsed ? "w-16" : "w-64"}`}>
      <div className="flex items-center gap-2 px-4 py-5 border-b border-white/5">
        <div className="w-8 h-8 rounded bg-amber/20 border border-amber/40 flex items-center justify-center text-amber font-bold">S</div>
        {!collapsed && <div><div className="font-display font-bold text-sm">SafeSphere AI</div><div className="text-[10px] text-steel">Industrial Safety</div></div>}
      </div>
      <nav className="flex-1 overflow-y-auto scrollbar-thin py-3">
        {items.map((it) => (
          <NavLink key={it.to} to={it.to} className={({ isActive }) =>
            `flex items-center gap-3 px-4 py-2.5 mx-2 rounded-md text-sm transition ${isActive ? "bg-amber/15 text-amber border border-amber/30" : "text-ivory/70 hover:bg-white/5"}`}>
            <it.icon size={18} />
            {!collapsed && <span>{it.label}</span>}
          </NavLink>
        ))}
      </nav>
      <button onClick={() => setCollapsed(!collapsed)} className="m-3 p-2 rounded-md bg-white/5 hover:bg-white/10 text-steel">
        {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
      </button>
    </aside>
  );
}
