import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Play, ShieldCheck, Clock, Activity, Clapperboard, Video } from "lucide-react";
import * as api from "../lib/api";
import { useApp } from "../context/AppContext";
import { useAnalysis } from "../context/AnalysisContext";
import { Card, Title, Sub, DemoTag, Button, Badge, Kpi } from "../components/ui";
import FlipCard from "../components/FlipCard";

export default function Intro() {
  const { kpis, demoMode } = useApp();
  const { sessions } = useAnalysis();
  const [caps, setCaps] = useState<any>(null);
  const [risk, setRisk] = useState<any>(null);

  useEffect(() => {
    api.get("/cv/capabilities").then(setCaps).catch(() => {});
    api.get("/risk").then(setRisk).catch(() => {});
  }, []);

  const completedSessions = sessions.filter((s: any) => s.status === "completed").length;

  return (
    <div className="min-h-screen relative z-10 page-rise">
      <section className="relative overflow-hidden">
        <div className="max-w-7xl mx-auto px-6 md:px-10 pt-16 md:pt-24 pb-12">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
            <div>
              <div className="text-[10.5px] font-semibold tracking-[0.22em] text-gold/80 uppercase mb-3">
                Industrial Safety Intelligence
              </div>
              <h1 className="font-display text-4xl md:text-6xl font-bold tracking-tight leading-[1.05]">
                See the Risk. <span className="text-gold">Before it becomes</span> an incident.
              </h1>
              <p className="text-silver mt-5 text-base md:text-lg max-w-xl">
                Transforming industrial surveillance into intelligent, predictive workplace safety.
                Live facility monitoring, 3D digital twin, and video intelligence in one platform.
              </p>
              <div className="flex flex-wrap gap-3 mt-8">
                <Link to="/app/command" className="btn btn-gold">
                  Explore SafeSphere <ArrowRight size={15} />
                </Link>
                <Link to="/video-intelligence" className="btn btn-ghost">
                  <Clapperboard size={15} /> Video Intelligence
                </Link>
              </div>
              <div className="flex flex-wrap items-center gap-3 mt-6 text-xs text-silver">
                <span className="flex items-center gap-1.5"><ShieldCheck size={13} className="text-gold" /> Person detection: {caps?.person_detection?.available ? "available" : "checking…"}</span>
                <span className="flex items-center gap-1.5"><Video size={13} className="text-gold" /> Video sessions: {completedSessions}</span>
                {demoMode && <DemoTag title="Facility records come from seeded demonstration data." />}
              </div>
            </div>

            <div className="glass rounded-glass p-5 scan-sweep">
              <div className="flex items-center justify-between mb-3">
                <div className="font-display font-semibold">Live facility snapshot</div>
                {demoMode && <DemoTag />}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Kpi label="Overall Status" value={kpis?.overallStatus?.toUpperCase() || "—"} hint="Facility safety state" />
                <Kpi label="Active Incidents" value={kpis?.activeIncidents ?? "—"} hint="Open incidents" accent="red" />
                <Kpi label="Workers Monitored" value={kpis?.workersMonitored ?? "—"} hint="Across all zones" />
                <Kpi label="Risk Score" value={risk?.overall ?? "—"} hint={risk?.category ? `${risk.category} risk` : "—"} accent="amber" />
              </div>
              <div className="mt-4 text-xs text-silver">
                PPE model: {caps?.ppe_detection?.available ? "available" : "not bundled (planned integration)"}.
                Risk trend is derived from recorded events.
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-6 md:px-10 py-12">
        <div className="flex items-end justify-between mb-6">
          <div>
            <div className="text-[10.5px] font-semibold tracking-[0.22em] text-gold/80 uppercase mb-1.5">Platform modules</div>
            <Title>Explore the platform</Title>
            <Sub>Flip any card to see what it does.</Sub>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <FlipCard
            height={200}
            ariaLabel="Live Monitoring"
            front={<ModuleFront title="Live Monitoring" sub="Camera feeds, detection overlays" icon={<Video size={22} />} />}
            back={<ModuleBack text="Watch camera feeds, run person detection on captured frames, and review model capabilities. Uploaded video plays locally; no fake LIVE status." />}
          />
          <FlipCard
            height={200}
            ariaLabel="Digital Twin"
            front={<ModuleFront title="Digital Twin" sub="3D factory environment" icon={<BoxIcon />} />}
            back={<ModuleBack text="Interactive 3D factory with zones, machines, workers, risk heat floor and hologram labels. Requires WebGL; falls back to a static view." />}
          />
          <FlipCard
            height={200}
            ariaLabel="Video Intelligence"
            front={<ModuleFront title="Video Intelligence" sub="Analyse recorded footage" icon={<Clapperboard size={22} />} />}
            back={<ModuleBack text="Upload, pick a demo clip, or import a URL. Frame extraction, person detection, tracking, proximity and fall findings, risk score, timeline player, evidence frames, reports." />}
          />
          <FlipCard
            height={200}
            ariaLabel="PPE Intelligence"
            front={<ModuleFront title="PPE Intelligence" sub="Helmet and vest compliance" icon={<ShieldCheck size={22} />} />}
            back={<ModuleBack text="PPE detection needs trained model weights that are not bundled. The page shows live facility events when available and marks the model as unavailable." />}
          />
          <FlipCard
            height={200}
            ariaLabel="Predictive Risk"
            front={<ModuleFront title="Predictive Risk" sub="Risk scoring and simulation" icon={<Activity size={22} />} />}
            back={<ModuleBack text="Overall risk score, risk factors, trend derived from events, and a scenario simulator. Simulations are labelled as simulations." />}
          />
          <FlipCard
            height={200}
            ariaLabel="AI Copilot"
            front={<ModuleFront title="AI Copilot" sub="Ask about safety data" icon={<MessageSquareIcon />} />}
            back={<ModuleBack text="Ask questions about facility data or the active video session. Answers cite evidence with timestamps." />}
          />
        </div>
      </section>

      <footer className="max-w-7xl mx-auto px-6 md:px-10 py-8 text-xs text-silver/70 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06]">
        <span>© 2026 SafeSphere AI · Industrial Safety Intelligence</span>
        <span>Facility records are seeded demonstration data unless labelled otherwise.</span>
      </footer>
    </div>
  );
}

function ModuleFront({ title, sub, icon }: { title: string; sub: string; icon: React.ReactNode }) {
  return (
    <div className="h-full flex flex-col justify-between p-5">
      <div className="w-10 h-10 rounded-control bg-gold/12 border border-gold/35 text-gold grid place-items-center">{icon}</div>
      <div>
        <div className="font-display font-semibold text-lg">{title}</div>
        <div className="text-xs text-silver mt-1">{sub}</div>
      </div>
    </div>
  );
}

function ModuleBack({ text }: { text: string }) {
  return (
    <div className="h-full p-5 flex items-center">
      <p className="text-sm text-ivory/90 leading-relaxed">{text}</p>
    </div>
  );
}

function BoxIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M12 2 21 7v10l-9 5-9-5V7z" />
      <path d="M12 22V12M3 7l9 5 9-5" />
    </svg>
  );
}

function MessageSquareIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  );
}