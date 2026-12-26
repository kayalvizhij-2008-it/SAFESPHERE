import React, { useEffect, useState } from "react";
import * as api from "../lib/api";
import { useAnalysis } from "../context/AnalysisContext";
import { Card, Title, Sub, PageHeader, DemoTag, Badge } from "../components/ui";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";

export default function PPE() {
  const { mode, active } = useAnalysis();
  const [events, setEvents] = useState<any[]>([]);
  const [caps, setCaps] = useState<any>(null);
  useEffect(() => { api.get("/events?kind=ppe&limit=500").then(setEvents).catch(() => {}); api.get("/cv/capabilities").then(setCaps).catch(() => {}); }, []);

  const missingCounts = React.useMemo(() => {
    const c: Record<string, number> = {};
    events.forEach((e) => { const m = e.meta?.missing || "unknown"; c[m] = (c[m] || 0) + 1; });
    return Object.entries(c).map(([k, v]) => ({ name: k, value: v }));
  }, [events]);

  const COLORS = ["#FFB547", "#F47738", "#E84C3D", "#92979D"];

  return (
    <div className="p-6 space-y-4">
      <PageHeader eyebrow="PPE Intelligence" title="PPE Intelligence" subtitle="Helmet and vest compliance tracking." />
      {caps && !caps.ppe_detection?.available && (
        <Card className="border-amber/30">
          <div className="text-sm text-amber font-medium">PPE model unavailable</div>
          <div className="text-xs text-silver mt-1">PPE detection requires trained model weights that are not bundled in this build. Live facility PPE events are shown when available; uploaded video does not report PPE.</div>
        </Card>
      )}
      {mode === "video" && active?.status === "completed" && (
        <Card className="border-gold/20">
          <div className="text-xs text-gold">Video Analysis Mode · PPE is not measured for uploaded video. Showing live facility events only.</div>
        </Card>
      )}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card><div className="text-xs text-steel">Total PPE Events</div><div className="text-3xl font-display font-bold mt-2">{events.length}</div></Card>
        <Card><div className="text-xs text-steel">High Severity</div><div className="text-3xl font-display font-bold mt-2">{events.filter((e) => e.severity === "high" || e.severity === "critical").length}</div></Card>
        <Card><div className="text-xs text-steel">Unique Workers</div><div className="text-3xl font-display font-bold mt-2">{new Set(events.map((e) => e.tracking_id)).size}</div></Card>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <div className="font-display font-semibold mb-3">Missing PPE Distribution</div>
          <ResponsiveContainer width="100%" height={260}>
            <PieChart>
              <Pie data={missingCounts} dataKey="value" nameKey="name" outerRadius={90} label>
                {missingCounts.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
              </Pie>
              <Tooltip contentStyle={{ background: "#202226", border: "1px solid #333" }} />
            </PieChart>
          </ResponsiveContainer>
        </Card>
        <Card>
          <div className="font-display font-semibold mb-3">Recent PPE Violations</div>
          <div className="space-y-2 max-h-72 overflow-y-auto scrollbar-thin">
            {events.slice(0, 20).map((e) => (
              <div key={e.id} className="p-2 bg-obsidian/40 rounded border border-white/5 text-sm">
                <div className="flex justify-between"><span>{e.tracking_id} — {e.meta?.missing}</span><span className="text-steel text-xs">{e.severity}</span></div>
                <div className="text-xs text-steel">{e.zone_id} • {e.camera_id} • {new Date(e.timestamp).toLocaleString()}</div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
