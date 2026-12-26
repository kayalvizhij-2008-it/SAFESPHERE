import React, { useEffect, useState } from "react";
import * as api from "../lib/api";
import { useAnalysis } from "../context/AnalysisContext";
import { Card, Title, Sub, PageHeader } from "../components/ui";
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";

export default function Analytics() {
  const { mode, active } = useAnalysis();
  const [events, setEvents] = useState<any[]>([]);
  const [incidents, setIncidents] = useState<any[]>([]);
  useEffect(() => {
    api.get("/events?limit=500").then(setEvents).catch(() => {});
    api.get("/incidents").then(setIncidents).catch(() => {});
  }, []);

  const byKind = React.useMemo(() => {
    const c: Record<string, number> = {};
    events.forEach((e) => { c[e.kind] = (c[e.kind] || 0) + 1; });
    return Object.entries(c).map(([k, v]) => ({ name: k, value: v }));
  }, [events]);

  const byZone = React.useMemo(() => {
    const c: Record<string, number> = {};
    events.forEach((e) => { c[e.zone_id] = (c[e.zone_id] || 0) + 1; });
    return Object.entries(c).map(([k, v]) => ({ name: k, value: v }));
  }, [events]);

  const COLORS = ["#FFB547", "#F47738", "#E84C3D", "#D9B36C", "#92979D", "#4a5058"];

  return (
    <div className="p-6 space-y-4">
      <PageHeader eyebrow="Safety Analytics" title="Safety Analytics" subtitle="Shift, zone and incident analytics." />
      {mode === "video" && active?.status === "completed" && (
        <Card className="border-gold/20">
          <div className="text-xs text-gold mb-2">Video Analysis Mode · {active.events?.length ?? 0} finding(s) · risk {active.risk?.score?.toFixed?.(1)} ({active.risk?.category})</div>
          <div className="text-xs text-silver">Severity distribution: {Object.entries(active.summary?.eventsBySeverity || {}).map(([k,v]) => `${k}: ${v}`).join(", ") || "none"}.</div>
        </Card>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <div className="font-display font-semibold mb-3">Events by Type</div>
          <ResponsiveContainer width="100%" height={240}>
            <PieChart>
              <Pie data={byKind} dataKey="value" nameKey="name" outerRadius={90} label>
                {byKind.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
              </Pie>
              <Tooltip contentStyle={{ background: "#202226", border: "1px solid #333" }} />
            </PieChart>
          </ResponsiveContainer>
        </Card>
        <Card>
          <div className="font-display font-semibold mb-3">Events by Zone</div>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={byZone}>
              <XAxis dataKey="name" /><YAxis /><Tooltip contentStyle={{ background: "#202226", border: "1px solid #333" }} />
              <Bar dataKey="value" fill="#FFB547" />
            </BarChart>
          </ResponsiveContainer>
        </Card>
      </div>
      <Card>
        <div className="font-display font-semibold mb-3">Incident Trend</div>
        <ResponsiveContainer width="100%" height={200}>
          <LineChart data={incidents.slice().reverse().map((i, idx) => ({ idx, sev: i.severity === "critical" ? 4 : i.severity === "high" ? 3 : i.severity === "medium" ? 2 : 1 }))}>
            <XAxis dataKey="idx" hide /><YAxis domain={[0, 4]} />
            <Tooltip contentStyle={{ background: "#202226", border: "1px solid #333" }} />
            <Line type="monotone" dataKey="sev" stroke="#F47738" strokeWidth={2} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </Card>
    </div>
  );
}
