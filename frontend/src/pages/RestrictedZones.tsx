import React, { useEffect, useMemo, useState } from "react";
import * as api from "../lib/api";
import { useAnalysis } from "../context/AnalysisContext";
import { useApp } from "../context/AppContext";
import { Card, PageHeader, Badge, Button, Kpi, Spinner, Empty, DemoTag } from "../components/ui";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell } from "recharts";

const tooltipStyle = { background: "#121419", border: "1px solid rgba(216,178,106,.28)", borderRadius: 8, color: "#F4EFE6", fontSize: 11 };
const axis = { tick: { fill: "#91979D", fontSize: 10 }, axisLine: { stroke: "rgba(255,255,255,.12)" }, tickLine: false };
const statusColor = (s: string) => (s === "critical" ? "#D95D4F" : s === "warning" ? "#E89A46" : "#4B8C69");
const statusBadge = (s: string) => (s === "critical" ? "red" : s === "warning" ? "amber" : "green");

export default function RestrictedZones() {
  const { mode, active } = useAnalysis();
  const { demoMode, refresh } = useApp();
  const [zones, setZones] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [evZone, setEvZone] = useState("all");
  const [saving, setSaving] = useState("");

  const load = () => {
    setLoading(true);
    setErr("");
    Promise.all([
      api.get("/zones?siteId=SITE-01"),
      api.get("/events?kind=zone&limit=200"),
    ])
      .then(([z, e]) => { setZones(z || []); setEvents(e || []); })
      .catch((e: any) => setErr(e?.message || "Could not load zones."))
      .finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, []);

  const setStatus = async (zid: string, status: string) => {
    setSaving(zid);
    setMsg("");
    setErr("");
    try {
      await api.put(`/zones/${zid}`, { status });
      setZones((prev) => prev.map((z) => (z.id === zid ? { ...z, status } : z)));
      setMsg(`Zone ${zid} status set to ${status}.`);
      refresh();
    } catch (e: any) {
      setErr(e?.message || "Could not update zone status.");
    } finally {
      setSaving("");
    }
  };

  const riskData = useMemo(() => zones.map((z) => ({ name: z.name, risk: z.risk_score, status: z.status })).sort((a, b) => (b.risk || 0) - (a.risk || 0)), [zones]);
  const filteredEvents = evZone === "all" ? events : events.filter((e) => e.zone_id === evZone);
  const critical = zones.filter((z) => z.status === "critical").length;
  const warning = zones.filter((z) => z.status === "warning").length;
  const restricted = zones.filter((z) => z.kind === "restricted").length;

  return (
    <div className="p-6 space-y-5 page-rise">
      <PageHeader
        eyebrow="Restricted Zones"
        title="Restricted Zones"
        subtitle="Configured hazard zones, live status control and recorded zone-entry events."
        tag={demoMode ? <DemoTag label="Seeded demo records" /> : <Badge color="green">Live records</Badge>}
        actions={<Button size="sm" variant="secondary" onClick={load} disabled={loading}>{loading ? <Spinner /> : null} Refresh</Button>}
      />

      {msg && <Card className="border-success/30"><div className="text-sm text-success">{msg}</div></Card>}
      {err && <Card className="border-critical/30"><div className="text-sm text-[#ff8a95]">{err}</div><div className="mt-2"><Button size="sm" variant="secondary" onClick={load}>Retry</Button></div></Card>}

      {mode === "video" && active?.status === "completed" && (
        <Card className="border-gold/20">
          <div className="text-xs text-gold">
            Video Analysis Mode · No calibrated zone mapping exists for uploaded video. Zone records below are facility records; clip findings are listed on Video Intelligence.
          </div>
        </Card>
      )}

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <Kpi label="Zones configured" value={loading ? "…" : zones.length} hint="Across the site" tag={demoMode ? <DemoTag /> : undefined} />
        <Kpi label="Restricted kind" value={loading ? "…" : restricted} hint="Access-controlled areas" tag={demoMode ? <DemoTag /> : undefined} />
        <Kpi label="Critical status" value={loading ? "…" : critical} hint="Immediate attention" accent="red" tag={demoMode ? <DemoTag /> : undefined} />
        <Kpi label="Zone-entry events" value={loading ? "…" : events.length} hint="Recorded entries" accent="amber" tag={demoMode ? <DemoTag /> : undefined} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Card className="xl:col-span-2">
          <div className="font-display font-semibold mb-1">Zone risk ranking</div>
          <div className="text-[11px] text-silver mb-3">Stored risk score per zone · colour shows current status</div>
          {loading ? <div className="h-[240px] rounded-[12px] bg-white/[0.03] animate-pulse" /> : riskData.length === 0 ? <Empty>No zones configured.</Empty> : (
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={riskData} layout="vertical" margin={{ left: 12, right: 24 }}>
                <CartesianGrid stroke="rgba(255,255,255,.06)" horizontal={false} />
                <XAxis type="number" domain={[0, 100]} {...axis} />
                <YAxis type="category" dataKey="name" width={132} {...axis} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="risk" name="Risk score" radius={[0, 4, 4, 0]}>
                  {riskData.map((d, i) => <Cell key={i} fill={statusColor(d.status)} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
          <div className="flex flex-wrap gap-4 mt-2 text-[10px] text-silver">
            <span><span className="inline-block w-2 h-2 rounded-full bg-success mr-1" />Normal</span>
            <span><span className="inline-block w-2 h-2 rounded-full bg-orange mr-1" />Warning</span>
            <span><span className="inline-block w-2 h-2 rounded-full bg-critical mr-1" />Critical</span>
            <span>{warning} zone(s) at warning status</span>
          </div>
        </Card>

        <Card>
          <div className="font-display font-semibold mb-1">Status summary</div>
          <div className="text-[11px] text-silver mb-3">Change a zone status to update the Command Center and risk inputs.</div>
          <div className="space-y-2 text-sm">
            {["normal", "warning", "critical"].map((s) => (
              <div key={s} className="flex items-center justify-between p-2.5 bg-obsidian/40 rounded-[10px] border border-white/5">
                <span className="flex items-center gap-2 capitalize text-silver"><span className="w-2 h-2 rounded-full" style={{ background: statusColor(s) }} />{s}</span>
                <span className="text-ivory tnum">{zones.filter((z) => z.status === s).length}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div>
        <div className="font-display font-semibold mb-3">Zone configuration</div>
        {loading ? <div className="flex items-center gap-2 text-sm text-silver"><Spinner /> Loading zones…</div> : zones.length === 0 ? <Empty>No zones configured.</Empty> : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {zones.map((z) => (
              <Card key={z.id}>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div>
                    <div className="font-display font-semibold">{z.name}</div>
                    <div className="text-[11px] text-silver">{z.id} · {z.kind}</div>
                  </div>
                  <Badge color={statusBadge(z.status)}>{z.status}</Badge>
                </div>
                <div className="grid grid-cols-3 gap-2 my-3 text-center">
                  <div className="p-2 rounded-[10px] bg-obsidian/40 border border-white/5"><div className="text-[10px] text-silver uppercase tracking-wider">Risk</div><div className="text-lg font-display font-bold tnum" style={{ color: statusColor(z.status) }}>{z.risk_score}</div></div>
                  <div className="p-2 rounded-[10px] bg-obsidian/40 border border-white/5"><div className="text-[10px] text-silver uppercase tracking-wider">Workers</div><div className="text-lg font-display font-bold tnum">{z.workers}</div></div>
                  <div className="p-2 rounded-[10px] bg-obsidian/40 border border-white/5"><div className="text-[10px] text-silver uppercase tracking-wider">Machines</div><div className="text-lg font-display font-bold tnum">{z.machines}</div></div>
                </div>
                <div className="text-[11px] text-silver mb-3">Polygon vertices: {Array.isArray(z.polygon) ? z.polygon.length : 0} · Site {z.site_id}</div>
                <label className="text-[11px] text-silver block mb-1" htmlFor={`zone-status-${z.id}`}>Set status</label>
                <div className="flex gap-2">
                  <select id={`zone-status-${z.id}`} value={z.status} onChange={(e) => setStatus(z.id, e.target.value)} disabled={saving === z.id} className="field !py-1.5 !px-2.5 !text-xs flex-1">
                    <option value="normal">normal</option>
                    <option value="warning">warning</option>
                    <option value="critical">critical</option>
                    <option value="inspection">inspection</option>
                  </select>
                  {saving === z.id && <Spinner />}
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <div className="font-display font-semibold">Zone entry events</div>
            <div className="text-[11px] text-silver">{filteredEvents.length} recorded entr{filteredEvents.length === 1 ? "y" : "ies"}</div>
          </div>
          <label className="text-xs text-silver flex items-center gap-2">
            Zone
            <select value={evZone} onChange={(e) => setEvZone(e.target.value)} className="field !w-auto !py-1.5 !px-2.5 !text-xs">
              <option value="all">All zones</option>
              {zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
            </select>
          </label>
        </div>
        {loading ? <div className="flex items-center gap-2 text-sm text-silver"><Spinner /> Loading events…</div> : filteredEvents.length === 0 ? <Empty>No zone-entry events for this zone.</Empty> : (
          <div className="overflow-x-auto max-h-80 overflow-y-auto scrollbar-thin">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-graphite">
                <tr className="text-silver text-left border-b border-white/10">
                  <th className="py-2 pr-3">Event</th><th className="py-2 pr-3">Worker</th><th className="py-2 pr-3">Zone</th>
                  <th className="py-2 pr-3">Camera</th><th className="py-2 pr-3">Duration</th><th className="py-2 pr-3">Severity</th><th className="py-2">Time</th>
                </tr>
              </thead>
              <tbody>
                {filteredEvents.slice(0, 60).map((e) => (
                  <tr key={e.id} className="border-b border-white/5">
                    <td className="py-2 pr-3 text-silver">{e.id}</td>
                    <td className="py-2 pr-3 text-ivory">{e.tracking_id || "—"}</td>
                    <td className="py-2 pr-3">{zones.find((z) => z.id === e.zone_id)?.name || e.zone_id}</td>
                    <td className="py-2 pr-3 text-silver">{e.camera_id}</td>
                    <td className="py-2 pr-3 text-silver">{e.meta?.durationSec != null ? `${e.meta.durationSec}s` : "—"}</td>
                    <td className="py-2 pr-3"><Badge color={e.severity === "critical" || e.severity === "high" ? "red" : e.severity === "medium" ? "amber" : "green"}>{e.severity}</Badge></td>
                    <td className="py-2 text-silver whitespace-nowrap">{new Date(e.timestamp).toLocaleString()}</td>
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
