import React, { useEffect, useMemo, useState } from "react";
import * as api from "../lib/api";
import { useApp } from "../context/AppContext";
import { Card, PageHeader, DemoTag, Badge, Kpi, Button, Spinner, Empty } from "../components/ui";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from "recharts";

const tooltipStyle = { background: "#121419", border: "1px solid rgba(216,178,106,.28)", borderRadius: 8, color: "#F4EFE6", fontSize: 11 };
const axis = { tick: { fill: "#91979D", fontSize: 10 }, axisLine: { stroke: "rgba(255,255,255,.12)" }, tickLine: false };

export default function Workforce() {
  const { demoMode } = useApp();
  const [workers, setWorkers] = useState<any[]>([]);
  const [zones, setZones] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [search, setSearch] = useState("");
  const [zoneFilter, setZoneFilter] = useState("all");

  const load = () => {
    setLoading(true);
    setErr("");
    Promise.all([
      api.get("/workers"),
      api.get("/zones"),
      api.get("/events?limit=500"),
    ])
      .then(([w, z, e]) => { setWorkers(w || []); setZones(z || []); setEvents(e || []); })
      .catch((e: any) => setErr(e?.message || "Could not load workforce data."))
      .finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, []);

  const zoneName = (id: string) => zones.find((z: any) => z.id === id)?.name || id;
  const rated = workers.filter((w: any) => w.helmet && w.vest).length;
  const helmet = workers.filter((w: any) => w.helmet).length;
  const vest = workers.filter((w: any) => w.vest).length;

  const complianceByZone = useMemo(() => zones.map((z: any) => {
    const ws = workers.filter((w: any) => w.zone_id === z.id);
    const pct = (n: number) => (ws.length ? Math.round((100 * n) / ws.length) : 0);
    return { name: z.name, workers: ws.length, helmet: pct(ws.filter((w: any) => w.helmet).length), vest: pct(ws.filter((w: any) => w.vest).length), both: pct(ws.filter((w: any) => w.helmet && w.vest).length) };
  }).filter((z: any) => z.workers > 0), [zones, workers]);

  const violationsByWorker = useMemo(() => {
    const c: Record<string, number> = {};
    events.forEach((e: any) => { if (e.tracking_id) c[e.tracking_id] = (c[e.tracking_id] || 0) + 1; });
    return Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 10);
  }, [events]);
  const maxViol = violationsByWorker[0]?.[1] || 1;

  const filtered = useMemo(() => workers.filter((w: any) => {
    const q = search.trim().toLowerCase();
    const matchQ = !q || String(w.tracking_id).toLowerCase().includes(q) || String(w.id).toLowerCase().includes(q) || zoneName(w.zone_id).toLowerCase().includes(q);
    const matchZ = zoneFilter === "all" || w.zone_id === zoneFilter;
    return matchQ && matchZ;
  }), [workers, search, zoneFilter, zones]);

  return (
    <div className="p-6 space-y-5 page-rise">
      <PageHeader
        eyebrow="Workforce"
        title="Workforce Safety"
        subtitle="Privacy-preserving worker records keyed by tracking ID. No names, faces or biometric data are stored."
        tag={demoMode ? <DemoTag label="Seeded demo records" /> : <Badge color="green">Live records</Badge>}
        actions={<Button size="sm" variant="secondary" onClick={load} disabled={loading}>{loading ? <Spinner /> : null} Refresh</Button>}
      />

      {err && <Card className="border-critical/30"><div className="text-sm text-[#ff8a95]">{err}</div><div className="mt-2"><Button size="sm" variant="secondary" onClick={load}>Retry</Button></div></Card>}

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <Kpi label="Workers in records" value={loading ? "…" : workers.length} hint="Tracking IDs across zones" tag={demoMode ? <DemoTag /> : undefined} />
        <Kpi label="Helmet present" value={loading ? "…" : workers.length ? `${Math.round((100 * helmet) / workers.length)}%` : "—"} hint={`${helmet} of ${workers.length} workers`} accent="green" tag={demoMode ? <DemoTag /> : undefined} />
        <Kpi label="Vest present" value={loading ? "…" : workers.length ? `${Math.round((100 * vest) / workers.length)}%` : "—"} hint={`${vest} of ${workers.length} workers`} accent="green" tag={demoMode ? <DemoTag /> : undefined} />
        <Kpi label="Fully compliant" value={loading ? "…" : workers.length ? `${Math.round((100 * rated) / workers.length)}%` : "—"} hint="Helmet and vest present" accent="amber" tag={demoMode ? <DemoTag /> : undefined} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <Card>
          <div className="font-display font-semibold mb-1">Compliance by zone</div>
          <div className="text-[11px] text-silver mb-3">Share of workers in each zone with PPE recorded as present</div>
          {loading ? <div className="h-[240px] animate-pulse bg-white/[0.03] rounded" /> : complianceByZone.length === 0 ? <Empty>No workers are assigned to zones.</Empty> : (
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={complianceByZone} margin={{ bottom: 8 }}>
                <CartesianGrid stroke="rgba(255,255,255,.06)" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: "#91979D", fontSize: 9 }} interval={0} axisLine={{ stroke: "rgba(255,255,255,.12)" }} tickLine={false} />
                <YAxis domain={[0, 100]} unit="%" {...axis} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="helmet" name="Helmet" fill="#D8B26A" radius={[4, 4, 0, 0]} />
                <Bar dataKey="vest" name="Vest" fill="#75A988" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </Card>

        <Card>
          <div className="font-display font-semibold mb-1">Event frequency by worker</div>
          <div className="text-[11px] text-silver mb-3">Top tracking IDs by recorded events (all kinds)</div>
          {loading ? <div className="h-[240px] animate-pulse bg-white/[0.03] rounded" /> : violationsByWorker.length === 0 ? <Empty>No events recorded.</Empty> : (
            <div className="space-y-2.5">
              {violationsByWorker.map(([tid, n]) => (
                <div key={tid} className="flex items-center gap-3">
                  <span className="text-xs text-ivory w-16 shrink-0">{tid}</span>
                  <div className="flex-1 bg-obsidian/50 rounded-pill h-2.5 overflow-hidden">
                    <div className="bg-gradient-to-r from-amber to-orange h-full rounded-pill" style={{ width: `${Math.max(4, (n / maxViol) * 100)}%` }} />
                  </div>
                  <span className="text-xs text-silver w-8 text-right tnum">{n}</span>
                </div>
              ))}
              <div className="text-[11px] text-silver/70 pt-1">Event counts include seeded demonstration records while demo mode is on.</div>
            </div>
          )}
        </Card>
      </div>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <div className="font-display font-semibold">Worker records</div>
            <div className="text-[11px] text-silver">{filtered.length} of {workers.length} shown</div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search tracking ID or zone…" className="field !w-auto !py-1.5 !px-2.5 !text-xs w-56" aria-label="Search workers" />
            <select value={zoneFilter} onChange={(e) => setZoneFilter(e.target.value)} className="field !w-auto !py-1.5 !px-2.5 !text-xs" aria-label="Filter by zone">
              <option value="all">All zones</option>
              {zones.map((z: any) => <option key={z.id} value={z.id}>{z.name}</option>)}
            </select>
          </div>
        </div>
        {loading ? <div className="flex items-center gap-2 text-sm text-silver"><Spinner /> Loading workers…</div>
          : filtered.length === 0 ? <Empty>No worker records match this filter.</Empty> : (
          <div className="overflow-x-auto max-h-96 overflow-y-auto scrollbar-thin">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-graphite">
                <tr className="text-silver text-left border-b border-white/10">
                  <th className="py-2 pr-3">Record</th><th className="py-2 pr-3">Tracking ID</th><th className="py-2 pr-3">Zone</th>
                  <th className="py-2 pr-3">Helmet</th><th className="py-2 pr-3">Vest</th><th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((w: any) => (
                  <tr key={w.id} className="border-b border-white/5">
                    <td className="py-2 pr-3 text-silver">{w.id}</td>
                    <td className="py-2 pr-3 text-ivory">{w.tracking_id}</td>
                    <td className="py-2 pr-3">{zoneName(w.zone_id)}</td>
                    <td className="py-2 pr-3"><Badge color={w.helmet ? "green" : "red"}>{w.helmet ? "Present" : "Missing"}</Badge></td>
                    <td className="py-2 pr-3"><Badge color={w.vest ? "green" : "red"}>{w.vest ? "Present" : "Missing"}</Badge></td>
                    <td className="py-2"><Badge color={w.helmet && w.vest ? "green" : "amber"}>{w.helmet && w.vest ? "Compliant" : "Review"}</Badge></td>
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
