import React, { useEffect, useMemo, useState } from "react";
import * as api from "../lib/api";
import { useAnalysis } from "../context/AnalysisContext";
import { useApp } from "../context/AppContext";
import { Card, PageHeader, DemoTag, Badge, Empty, Kpi, Button, Spinner } from "../components/ui";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend, CartesianGrid } from "recharts";

const COLORS = ["#D8B26A", "#E89A46", "#D95D4F", "#75A988", "#8E7CC3"];
const tooltipStyle = { background: "#121419", border: "1px solid rgba(216,178,106,.28)", borderRadius: 8, color: "#F4EFE6", fontSize: 11 };
const axis = { tick: { fill: "#91979D", fontSize: 10 }, axisLine: { stroke: "rgba(255,255,255,.12)" }, tickLine: false };

const MISSING_LABEL: Record<string, string> = { helmet: "Helmet", vest: "Safety vest", both: "Helmet + vest", gloves: "Gloves", glasses: "Eye protection" };

export default function PPE() {
  const { mode, active } = useAnalysis();
  const { demoMode } = useApp();
  const [events, setEvents] = useState<any[]>([]);
  const [workers, setWorkers] = useState<any[]>([]);
  const [zones, setZones] = useState<any[]>([]);
  const [caps, setCaps] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [filter, setFilter] = useState("all");

  const load = () => {
    setLoading(true);
    setErr("");
    Promise.all([
      api.get("/events?kind=ppe&limit=500"),
      api.get("/workers"),
      api.get("/zones"),
      api.get("/cv/capabilities"),
    ])
      .then(([ev, wk, zn, cp]) => { setEvents(ev || []); setWorkers(wk || []); setZones(zn || []); setCaps(cp); })
      .catch((e: any) => setErr(e?.message || "Could not load PPE data."))
      .finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, []);

  const complianceByZone = useMemo(() => {
    return zones.map((z: any) => {
      const ws = workers.filter((w: any) => w.zone_id === z.id);
      const pct = (n: number) => (ws.length ? Math.round((100 * n) / ws.length) : 0);
      return {
        name: z.name,
        workers: ws.length,
        helmet: pct(ws.filter((w: any) => w.helmet).length),
        vest: pct(ws.filter((w: any) => w.vest).length),
        both: pct(ws.filter((w: any) => w.helmet && w.vest).length),
      };
    }).filter((z: any) => z.workers > 0);
  }, [zones, workers]);

  const overall = useMemo(() => {
    if (!workers.length) return { helmet: 0, vest: 0, both: 0 };
    const pct = (n: number) => Math.round((100 * n) / workers.length);
    return {
      helmet: pct(workers.filter((w: any) => w.helmet).length),
      vest: pct(workers.filter((w: any) => w.vest).length),
      both: pct(workers.filter((w: any) => w.helmet && w.vest).length),
    };
  }, [workers]);

  const missingCounts = useMemo(() => {
    const c: Record<string, number> = {};
    events.forEach((e: any) => { const m = e.meta?.missing || "unknown"; c[m] = (c[m] || 0) + 1; });
    return Object.entries(c).map(([k, v]) => ({ name: MISSING_LABEL[k] || k, value: v }));
  }, [events]);

  const filteredEvents = useMemo(() => {
    if (filter === "all") return events;
    return events.filter((e: any) => (e.meta?.missing || "unknown") === filter);
  }, [events, filter]);

  const highSeverity = events.filter((e: any) => e.severity === "high" || e.severity === "critical").length;
  const ppeAvail = caps?.ppe_detection?.available;
  const videoPpeEvents = (active?.events || []).filter((e: any) => e.kind === "ppe");

  return (
    <div className="p-6 space-y-5 page-rise">
      <PageHeader
        eyebrow="PPE Intelligence"
        title="PPE Intelligence"
        subtitle="Helmet and vest compliance from stored worker records and recorded PPE events."
        tag={demoMode ? <DemoTag label="Seeded demo records" /> : <Badge color="green">Live records</Badge>}
        actions={<Button size="sm" variant="secondary" onClick={load} disabled={loading}>{loading ? <Spinner /> : null} Refresh</Button>}
      />

      {err && <Card className="border-critical/30"><div className="text-sm text-[#ff8a95]">{err}</div><div className="mt-2"><Button size="sm" variant="secondary" onClick={load}>Retry</Button></div></Card>}

      <Card className={ppeAvail ? "border-success/25" : "border-amber/30"}>
        <div className="flex flex-wrap items-center gap-2">
          <Badge color={ppeAvail ? "green" : "amber"}>{ppeAvail ? "PPE model available" : "PPE model unavailable"}</Badge>
          {ppeAvail ? (
            <span className="text-xs text-silver">
              <span className="text-ivory">{caps.ppe_detection.model}</span> · Dataset: {caps.ppe_detection.dataset} · Licence: {caps.ppe_detection.license}
            </span>
          ) : (
            <span className="text-xs text-silver">Uploaded-video PPE detection needs backend/models/ppe_yolo11s.onnx. Stored worker records are still shown.</span>
          )}
        </div>
        <div className="text-[11px] text-silver/80 mt-2">
          Video analysis reports confirmed PPE violations only after the persistence threshold (default 15s). Detections below the confidence threshold are marked Uncertain.
        </div>
      </Card>

      {mode === "video" && active?.status === "completed" && (
        <Card className="border-gold/20">
          <div className="text-sm text-gold font-medium">Video Analysis Mode · {active.title}</div>
          <div className="text-xs text-silver mt-1">
            {ppeAvail
              ? `PPE detection ran on this clip and reported ${videoPpeEvents.length} confirmed PPE finding(s).`
              : "PPE model is unavailable, so uploaded-video PPE was not assessed."}
            {" "}Worker compliance figures below come from facility records.
          </div>
          {videoPpeEvents.length > 0 && (
            <div className="mt-3 space-y-1">
              {videoPpeEvents.map((ev: any) => (
                <div key={ev.id} className="text-xs text-silver border-l-2 border-gold/40 pl-2 py-0.5 flex justify-between gap-2">
                  <span>{ev.frameTime?.toFixed?.(1)}s · {ev.title}</span>
                  <span className="text-silver/70">conf {ev.confidence != null ? `${Math.round(ev.confidence * 100)}%` : "—"} · {ev.reviewStatus}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <Kpi label="PPE events recorded" value={loading ? "…" : events.length} hint="Stored PPE observations" tag={demoMode ? <DemoTag /> : undefined} />
        <Kpi label="High / critical" value={loading ? "…" : highSeverity} hint="Needs supervisor review" accent="red" tag={demoMode ? <DemoTag /> : undefined} />
        <Kpi label="Helmet + vest compliance" value={loading ? "…" : `${overall.both}%`} hint={`${workers.length} stored workers`} accent="green" tag={demoMode ? <DemoTag /> : undefined} />
        <Kpi label="Workers in records" value={loading ? "…" : workers.length} hint={`Helmet ${overall.helmet}% · Vest ${overall.vest}%`} tag={demoMode ? <DemoTag /> : undefined} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <Card>
          <div className="font-display font-semibold mb-1">PPE compliance by zone</div>
          <div className="text-[11px] text-silver mb-3">Helmet and vest separately · share of workers in each zone</div>
          {complianceByZone.length === 0 ? <Empty>No workers are assigned to zones.</Empty> : (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={complianceByZone} margin={{ bottom: 8 }}>
                <CartesianGrid stroke="rgba(255,255,255,.06)" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: "#91979D", fontSize: 9 }} interval={0} axisLine={{ stroke: "rgba(255,255,255,.12)" }} tickLine={false} />
                <YAxis domain={[0, 100]} unit="%" {...axis} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="helmet" name="Helmet" fill="#D8B26A" radius={[4, 4, 0, 0]} />
                <Bar dataKey="vest" name="Vest" fill="#75A988" radius={[4, 4, 0, 0]} />
                <Bar dataKey="both" name="Both" fill="#E89A46" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </Card>

        <Card>
          <div className="font-display font-semibold mb-1">Missing PPE distribution</div>
          <div className="text-[11px] text-silver mb-3">Stored PPE events grouped by the item reported missing</div>
          {missingCounts.length === 0 ? <Empty>No PPE events are recorded.</Empty> : (
            <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie data={missingCounts} dataKey="value" nameKey="name" innerRadius={52} outerRadius={88} paddingAngle={3} label={(p: any) => `${p.name} ${p.value}`} labelLine={false}>
                  {missingCounts.map((_: any, i: number) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          )}
        </Card>
      </div>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <div className="font-display font-semibold">Recent PPE events</div>
            <div className="text-[11px] text-silver">Newest first · {filteredEvents.length} shown</div>
          </div>
          <label className="text-xs text-silver flex items-center gap-2">
            Missing item
            <select value={filter} onChange={(e) => setFilter(e.target.value)} className="field !w-auto !py-1.5 !px-2.5 !text-xs">
              <option value="all">All items</option>
              {Object.keys(MISSING_LABEL).map((k) => <option key={k} value={k}>{MISSING_LABEL[k]}</option>)}
            </select>
          </label>
        </div>
        {loading ? (
          <div className="flex items-center gap-2 text-silver text-sm"><Spinner /> Loading PPE events…</div>
        ) : filteredEvents.length === 0 ? (
          <Empty>No PPE events match this filter.</Empty>
        ) : (
          <div className="overflow-x-auto max-h-80 overflow-y-auto scrollbar-thin">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-silver text-left border-b border-white/10">
                  <th className="py-2 pr-3">Event</th><th className="py-2 pr-3">Missing item</th><th className="py-2 pr-3">Worker</th>
                  <th className="py-2 pr-3">Zone</th><th className="py-2 pr-3">Camera</th><th className="py-2 pr-3">Severity</th><th className="py-2 pr-3">Time</th>
                </tr>
              </thead>
              <tbody>
                {filteredEvents.slice(0, 60).map((e: any) => (
                  <tr key={e.id} className="border-b border-white/5">
                    <td className="py-2 pr-3 text-silver">{e.id}</td>
                    <td className="py-2 pr-3 text-ivory">{MISSING_LABEL[e.meta?.missing] || e.meta?.missing || "—"}</td>
                    <td className="py-2 pr-3">{e.tracking_id || "—"}</td>
                    <td className="py-2 pr-3">{e.zone_id}</td>
                    <td className="py-2 pr-3 text-silver">{e.camera_id}</td>
                    <td className="py-2 pr-3"><Badge color={e.severity === "critical" || e.severity === "high" ? "red" : e.severity === "medium" ? "amber" : "green"}>{e.severity}</Badge></td>
                    <td className="py-2 pr-3 text-silver whitespace-nowrap">{new Date(e.timestamp).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
