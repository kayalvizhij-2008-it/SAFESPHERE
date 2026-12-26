import React, { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Sidebar from "./Sidebar";
import TopNav from "./TopNav";
import AnalysisModeBar from "../AnalysisModeBar";

export default function Shell() {
  const location = useLocation();
  const compactRoute = location.pathname.startsWith("/app/monitoring") || location.pathname.startsWith("/app/twin");
  const [collapsed, setCollapsed] = useState<boolean>(compactRoute);
  const [mobileOpen, setMobileOpen] = useState(false);

  // Sidebar is 240px normally, 72px on Live Monitoring and Digital Twin.
  useEffect(() => {
    setCollapsed(compactRoute);
    setMobileOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  return (
    <div className="min-h-screen flex relative">
      <Sidebar collapsed={collapsed} setCollapsed={setCollapsed} mobileOpen={mobileOpen} setMobileOpen={setMobileOpen} />
      {mobileOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          className="fixed inset-0 z-40 bg-obsidian/70 backdrop-blur-sm md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}
      <div className="flex-1 flex flex-col min-w-0 relative z-10">
        <TopNav onMenu={() => setMobileOpen(true)} />
        <AnalysisModeBar />
        <main className="flex-1 min-w-0">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
