import React, { useEffect, useState } from "react";
import * as api from "../lib/api";
import { useApp } from "../context/AppContext";
import { Card, Title, Sub, Kpi } from "../components/ui";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LineChart, Line } from "recharts";

export default function CommandCenter() {
  const { kpis, risk } = useApp();
  const [incidents, setIncidents] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  useEffect(() => {
    api.get("/incidents?limit=10").then(setIncidents).catch(() => {});
    api.get("/events?limit=50").then(setEvents).catch(() => {});
  }, []);

  const sevData = React.useMemo(() => {
    const counts: Record<string, number> = { low: 0, medium: 0, high: 0, critical: 0 };
    incidents.forEach((i) => { counts[i.severity] = (counts[i.severity] || 0) + 1; });
    return Object.entries(counts).map(([k, v]) => ({ name: k, value: v }));
  }, [incidents]);

  const trend = risk?.trend || [];

  return (
    <div className="p-6 space-y-6">
      <div>
        <Title>Safety Command Center</Title>
        <Sub>Facility-wide industrial safety overview and live intelligence.</Sub>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Kpi label="Overall Status" value={kpis?.overallStatus?.toUpperCase() || "—"} hint="Facility safety state" />
        <Kpi label="Active Incidents" value={kpis?.activeIncidents ?? "—"} hint="Open incidents" />
        <Kpi label="Critical Hazards" value={kpis?.criticalHazards ?? "—"} hint="Requires immediate action" />
        <Kpi label="Workers Monitored" value={kpis?.workersMonitored ?? "—"} hint="Across all zones" />
        <Kpi label="PPE Compliance" value={`${kpis?.ppeCompliance ?? "—"}%`} hint="Helmet + vest" />
        <Kpi label="Zone Violations" value={kpis?.zoneViolations ?? "—"} hint="Restricted entries" />
        <Kpi label="Proximity Warnings" value={kpis?.proximityWarnings ?? "—"} hint="Machine proximity" />
        <Kpi label="Resolved Rate" value={`${kpis?.resolvedRate ?? "—"}%`} hint="Incident closure" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <div className="font-display font-semibold mb-3">Risk Trend (14 days)</div>
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={trend}>
              <XAxis dataKey="ts" hide />
              <YAxis domain={[0, 100]} />
              <Tooltip contentStyle={{ background: "#202226", border: "1px solid #333" }} />
              <Line type="monotone" dataKey="score" stroke="#FFB547" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </Card>
        <Card>
          <div className="font-display font-semibold mb-3">Incident Severity Distribution</div>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={sevData}>
              <XAxis dataKey="name" />
              <YAxis />
              <Tooltip contentStyle={{ background: "#202226", border: "1px solid #333" }} />
              <Bar dataKey="value" fill="#F47738" />
            </BarChart>
          </ResponsiveContainer>
        </Card>
      </div>

      <Card>
        <div className="font-display font-semibold mb-3">Live Incident Feed</div>
        <div className="space-y-2 max-h-72 overflow-y-auto scrollbar-thin">
          {incidents.slice(0, 12).map((inc) => (
            <div key={inc.id} className="flex items-center justify-between p-3 bg-obsidian/40 rounded border border-white/5">
              <div>
                <div className="text-sm font-medium">{inc.title}</div>
                <div className="text-xs text-steel">{inc.zone_id} • {inc.camera_id} • {new Date(inc.timestamp).toLocaleString()}</div>
              </div>
              <span className={`text-xs px-2 py-0.5 rounded border ${inc.severity === "critical" ? "bg-critical/15 text-critical border-critical/30" : inc.severity === "high" ? "bg-molten/15 text-molten border-molten/30" : "bg-amber/15 text-amber border-amber/30"}`}>{inc.severity}</span>
            </div>
          ))}
          {incidents.length === 0 && <div className="text-steel text-sm">No incidents.</div>}
        </div>
      </Card>
    </div>
  );
}
