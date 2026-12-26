import React, { useEffect, useState } from "react";
import * as api from "../lib/api";
import { useApp } from "../context/AppContext";
import { useAnalysis } from "../context/AnalysisContext";
import { Card, Title, Sub, Kpi, DemoTag, Button, Badge, PageHeader, RiskBadge, SeverityBadge } from "../components/ui";
import FlipCard from "../components/FlipCard";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LineChart, Line, PieChart, Pie, Cell } from "recharts";

export default function CommandCenter() {
  const { kpis, risk, demoMode } = useApp();
  const { mode, active } = useAnalysis();
  const [incidents, setIncidents] = useState<any[]>([]);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);

  const load = () => {
    api.get("/incidents?limit=10").then(setIncidents).catch(() => {});
    api.get("/alerts").then(setAlerts).catch(() => {});
    api.get("/events?limit=200").then(setEvents).catch(() => {});
  };
  useEffect(() => { load(); }, []);

  const sevData = React.useMemo(() => {
    const counts: Record<string, number> = { low: 0, medium: 0, high: 0, critical: 0 };
    incidents.forEach((i) => { counts[i.severity] = (counts[i.severity] || 0) + 1; });
    return Object.entries(counts).map(([k, v]) => ({ name: k, value: v }));
  }, [incidents]);

  const trend = risk?.trend || [];

  const ackAlert = async (id: string) => {
    await api.put(`/alerts/${id}/ack`).catch(() => {});
    load();
  };

  const isVideo = mode === "video" && active?.status === "completed";

  return (
    <div className="p-6 space-y-6 page-rise">
      <PageHeader
        eyebrow="Safety Command Center"
        title="Command Center"
        subtitle="Facility-wide industrial safety overview and live intelligence."
        tag={demoMode ? <DemoTag /> : undefined}
      />

      {isVideo && (
        <Card className="border-gold/30 scan-sweep">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <div>
              <div className="text-[10px] font-bold tracking-[0.2em] text-gold uppercase">Video Analysis Mode</div>
              <div className="text-sm text-ivory mt-1">
                Showing results for <span className="font-medium">{active.title}</span> ({active.id}) · {active.summary?.eventsTotal ?? 0} finding(s) · risk {active.risk?.score?.toFixed?.(1)} ({active.risk?.category}).
              </div>
            </div>
            <RiskBadge category={active.risk?.category} score={active.risk?.score} />
          </div>
        </Card>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Kpi label="Overall Status" value={kpis?.overallStatus?.toUpperCase() || "—"} hint="Facility safety state" tag={demoMode ? <DemoTag /> : undefined} />
        <Kpi label="Active Incidents" value={kpis?.activeIncidents ?? "—"} hint="Open incidents" accent="red" tag={demoMode ? <DemoTag /> : undefined} />
        <Kpi label="Critical Hazards" value={kpis?.criticalHazards ?? "—"} hint="Requires immediate action" accent="red" tag={demoMode ? <DemoTag /> : undefined} />
        <Kpi label="Workers Monitored" value={kpis?.workersMonitored ?? "—"} hint="Across all zones" tag={demoMode ? <DemoTag /> : undefined} />
        <Kpi label="PPE Compliance" value={`${kpis?.ppeCompliance ?? "—"}%`} hint="Helmet + vest" tag={demoMode ? <DemoTag /> : undefined} />
        <Kpi label="Zone Violations" value={kpis?.zoneViolations ?? "—"} hint="Restricted entries" tag={demoMode ? <DemoTag /> : undefined} />
        <Kpi label="Proximity Warnings" value={kpis?.proximityWarnings ?? "—"} hint="Machine proximity" tag={demoMode ? <DemoTag /> : undefined} />
        <Kpi label="Resolved Rate" value={`${kpis?.resolvedRate ?? "—"}%`} hint="Incident closure" tag={demoMode ? <DemoTag /> : undefined} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <div className="font-display font-semibold mb-3">Risk Trend (14 days)</div>
          {demoMode && <div className="mb-2"><DemoTag label="Demo trend" /></div>}
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={trend}>
              <XAxis dataKey="ts" hide />
              <YAxis domain={[0, 100]} />
              <Tooltip contentStyle={{ background: "#121419", border: "1px solid rgba(216,178,106,0.28)", borderRadius: 10, fontSize: 12, color: "#F4EFE6" }} />
              <Line type="monotone" dataKey="score" stroke="#D8B26A" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
          {risk?.trendNote && <div className="text-[11px] text-silver mt-2">{risk.trendNote}</div>}
        </Card>
        <Card>
          <div className="font-display font-semibold mb-3">Incident Severity Distribution</div>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={sevData}>
              <XAxis dataKey="name" />
              <YAxis />
              <Tooltip contentStyle={{ background: "#121419", border: "1px solid rgba(216,178,106,0.28)", borderRadius: 10, fontSize: 12, color: "#F4EFE6" }} />
              <Bar dataKey="value" fill="#D96B27" />
            </BarChart>
          </ResponsiveContainer>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <div className="font-display font-semibold mb-3">Risk Factors</div>
          <div className="space-y-2">
            {(risk?.factors || []).map((f: any, i: number) => (
              <div key={i} className="flex items-center justify-between p-2 bg-obsidian/40 rounded border border-white/5">
                <div><div className="text-sm">{f.label}</div><div className="text-xs text-silver">{f.note}</div></div>
                <div className="text-amber font-bold tnum">{f.value}</div>
              </div>
            ))}
            {(risk?.factors || []).length === 0 && <div className="text-silver text-sm">No risk factors.</div>}
          </div>
        </Card>
        <Card>
          <div className="font-display font-semibold mb-3">Recent Alerts</div>
          <div className="space-y-2 max-h-72 overflow-y-auto scrollbar-thin">
            {alerts.slice(0, 8).map((a: any) => (
              <FlipCard
                key={a.id}
                height={96}
                ariaLabel={`Alert ${a.title}`}
                front={
                  <div className="p-3 h-full flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">{a.title}</div>
                      <div className="text-xs text-silver">{a.zone_id} • {a.camera_id}</div>
                    </div>
                    <SeverityBadge severity={a.severity} />
                  </div>
                }
                back={
                  <div className="p-3 h-full flex items-center justify-between gap-3">
                    <div className="text-xs text-silver">Acknowledge or dismiss this alert.</div>
                    <Button size="sm" variant="secondary" onClick={() => ackAlert(a.id)}>Acknowledge</Button>
                  </div>
                }
              />
            ))}
            {alerts.length === 0 && <div className="text-silver text-sm">No alerts.</div>}
          </div>
        </Card>
      </div>

      <Card>
        <div className="font-display font-semibold mb-3">Live Incident Feed</div>
        <div className="space-y-2 max-h-72 overflow-y-auto scrollbar-thin">
          {incidents.slice(0, 12).map((inc: any) => (
            <div key={inc.id} className="flex items-center justify-between p-3 bg-obsidian/40 rounded border border-white/5">
              <div className="min-w-0">
                <div className="text-sm font-medium truncate">{inc.title}</div>
                <div className="text-xs text-silver">{inc.zone_id} • {inc.camera_id} • {new Date(inc.timestamp).toLocaleString()}</div>
              </div>
              <SeverityBadge severity={inc.severity} />
            </div>
          ))}
          {incidents.length === 0 && <div className="text-silver text-sm">No incidents.</div>}
        </div>
      </Card>
    </div>
  );
}