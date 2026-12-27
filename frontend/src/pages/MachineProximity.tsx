import React, { useEffect, useMemo, useState } from "react";
import * as api from "../lib/api";
import { useAnalysis } from "../context/AnalysisContext";
import { useApp } from "../context/AppContext";
import { Card, PageHeader, Badge, Button, Kpi, Spinner, Empty, DemoTag } from "../components/ui";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";

const tooltipStyle = { background: "#121419", border: "1px solid rgba(216,178,106,.28)", borderRadius: 8, color: "#F4EFE6", fontSize: 11 };
const axis = { tick: { fill: "#91979D", fontSize: 10 }, axisLine: { stroke: "rgba(255,255,255,.12)" }, tickLine: false };

export default function MachineProximity() {
  const { mode, active } = useAnalysis();
  const { demoMode } = useApp();
  const [events, setEvents] = useState<any[]>([]);
  const [machines, setMachines] = useState<any[]>([]);
  const [zones, setZones] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [machineFilter, setMachineFilter] = useState("all");
  const [minSeverity, setMinSeverity] = useState("all");

  const load = () => {
    setLoading(true);
    setErr("");
    Promise.all([
      api.get("/events?kind=proximity&limit=300"),
      api.get("/machines"),
      api.get("/zones"),
    ])
      .then(([e, m, z]) => { setEvents(e || []); setMachines(m || []); setZones(z || []); })
      .catch((e: any) => setErr(e?.message || "Could not load proximity data."))
      .finally(() => setLoading(false));
  };
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const machineName = (id: string) => machines.find((m: any) => m.id === id)?.name || id;
  const zoneName = (id: string) => zones.find((z: any) => z.id === id)?.name || id;

  const byMachine = useMemo(() => {
    const c: Record<string, number> = {};
    events.forEach((e) => { const m = e.meta?.machine || "unknown"; c[m] = (c[m] || 0) + 1; });
    return Object.entries(c).map(([k, v]) => ({ name: machineName(k) === k ? k : machineName(k), value: v })).sort((a, b) => b.value - a.value);
  }, [events, machines]);

  const filtered = useMemo(() => events.filter((e) => {
    const matchMachine = machineFilter === "all" || (e.meta?.machine || "unknown") === machineFilter;
    const rank: Record<string, number> = { low: 1, medium: 2, high: 3, critical: 4 };
    const matchSev = minSeverity === "all" || (rank[e.severity] || 0) >= (rank[minSeverity] || 0);
    return matchMachine && matchSev;
  }), [events, machineFilter, minSeverity]);

  const highCount = events.filter((e) => e.severity === "high" || e.severity === "critical").length;
  const distances = events.map((e) => Number(e.meta?.distance)).filter((n) => Number.isFinite(n));
  const closest = distances.length ? Math.min(...distances) : null;
  const activeMachines = machines.filter((m) => m.status === "running").length;

  return (
    <div className="p-6 space-y-5 page-rise">
      <PageHeader
        eyebrow="Machine Proximity"
        title="Machine Proximity"
        subtitle="Worker-to-machine proximity warnings from recorded events. Distances are estimates unless camera calibration is configured."
        tag={demoMode ? <DemoTag label="Seeded demo records" /> : <Badge color="green">Live records</Badge>}
        actions={<Button size="sm" variant="secondary" onClick={load} disabled={loading}>{loading ? <Spinner /> : null} Refresh</Button>}
      />

      {err && <Card className="border-critical/30"><div className="text-sm text-[#ff8a95]">{err}</div><div className="mt-2"><Button size="sm" variant="secondary" onClick={load}>Retry</Button></div></Card>}

      {mode === "video" && active?.status === "completed" && (
        <Card className="border-gold/20">
          <div className="text-xs text-gold">
            Video Analysis Mode · Machine clearance is not measured for uploaded video without calibration. This clip has {active.events?.filter((e: any) => e.kind === "proximity").length ?? 0} image-space close-proximity finding(s). Facility records are shown below.
          </div>
        </Card>
      )}

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <Kpi label="Proximity warnings" value={loading ? "…" : events.length} hint="Recorded events" tag={demoMode ? <DemoTag /> : undefined} />
        <Kpi label="High / critical" value={loading ? "…" : highCount} hint="Need review" accent="red" tag={demoMode ? <DemoTag /> : undefined} />
        <Kpi label="Closest estimate" value={loading ? "…" : closest != null ? `${closest.toFixed(1)} m` : "—"} hint="Uncalibrated estimate" accent="amber" tag={demoMode ? <DemoTag /> : undefined} />
        <Kpi label="Machines running" value={loading ? "…" : `${activeMachines}/${machines.length}`} hint="Registered machines" tag={demoMode ? <DemoTag /> : undefined} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <Card>
          <div className="font-display font-semibold mb-1">Warnings by machine</div>
          <div className="text-[11px] text-silver mb-3">Recorded proximity events grouped by machine</div>
          {loading ? <div className="h-[240px] rounded-[12px] bg-white/[0.03] animate-pulse" /> : byMachine.length === 0 ? <Empty>No proximity events recorded.</Empty> : (
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={byMachine} margin={{ bottom: 8 }}>
                <CartesianGrid stroke="rgba(255,255,255,.06)" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: "#91979D", fontSize: 9 }} interval={0} axisLine={{ stroke: "rgba(255,255,255,.12)" }} tickLine={false} />
                <YAxis allowDecimals={false} {...axis} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="value" name="Warnings" fill="#E89A46" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </Card>

        <Card>
          <div className="font-display font-semibold mb-1">Registered machines</div>
          <div className="text-[11px] text-silver mb-3">{machines.length} machine(s) in the facility register</div>
          {loading ? <div className="flex items-center gap-2 text-sm text-silver"><Spinner /> Loading machines…</div> : machines.length === 0 ? <Empty>No machines registered.</Empty> : (
            <div className="space-y-2 max-h-[250px] overflow-y-auto scrollbar-thin">
              {machines.map((m: any) => (
                <div key={m.id} className="p-2.5 bg-obsidian/40 rounded-[10px] border border-white/5 text-sm flex justify-between gap-3 items-center">
                  <div className="min-w-0">
                    <div className="text-ivory truncate">{m.name}</div>
                    <div className="text-[11px] text-silver">{m.id} · {m.type} · {zoneName(m.zone_id)}</div>
                  </div>
                  <Badge color={m.status === "running" ? "green" : m.status === "maintenance" ? "amber" : "steel"}>{m.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <div className="font-display font-semibold">Recent proximity events</div>
            <div className="text-[11px] text-silver">{filtered.length} of {events.length} shown · newest first</div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-xs text-silver flex items-center gap-2">
              Machine
              <select value={machineFilter} onChange={(e) => setMachineFilter(e.target.value)} className="field !w-auto !py-1.5 !px-2.5 !text-xs">
                <option value="all">All machines</option>
                {Array.from(new Set(events.map((e) => e.meta?.machine || "unknown"))).map((m) => <option key={String(m)} value={String(m)}>{machineName(String(m))}</option>)}
              </select>
            </label>
            <label className="text-xs text-silver flex items-center gap-2">
              Severity
              <select value={minSeverity} onChange={(e) => setMinSeverity(e.target.value)} className="field !w-auto !py-1.5 !px-2.5 !text-xs">
                <option value="all">All</option>
                <option value="medium">Medium and above</option>
                <option value="high">High and above</option>
                <option value="critical">Critical only</option>
              </select>
            </label>
          </div>
        </div>
        {loading ? <div className="flex items-center gap-2 text-sm text-silver"><Spinner /> Loading events…</div> : filtered.length === 0 ? <Empty>No proximity events match this filter.</Empty> : (
          <div className="overflow-x-auto max-h-80 overflow-y-auto scrollbar-thin">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-graphite">
                <tr className="text-silver text-left border-b border-white/10">
                  <th className="py-2 pr-3">Event</th><th className="py-2 pr-3">Worker</th><th className="py-2 pr-3">Machine</th>
                  <th className="py-2 pr-3">Distance (est.)</th><th className="py-2 pr-3">Zone</th><th className="py-2 pr-3">Camera</th><th className="py-2 pr-3">Severity</th><th className="py-2">Time</th>
                </tr>
              </thead>
              <tbody>
                {filtered.slice(0, 60).map((e) => (
                  <tr key={e.id} className="border-b border-white/5">
                    <td className="py-2 pr-3 text-silver">{e.id}</td>
                    <td className="py-2 pr-3 text-ivory">{e.tracking_id || "—"}</td>
                    <td className="py-2 pr-3">{machineName(e.meta?.machine || "unknown")}</td>
                    <td className="py-2 pr-3 text-silver">{e.meta?.distance != null ? `${e.meta.distance} ${e.meta.unit || "m (est)"}` : "—"}</td>
                    <td className="py-2 pr-3">{zoneName(e.zone_id)}</td>
                    <td className="py-2 pr-3 text-silver">{e.camera_id}</td>
                    <td className="py-2 pr-3"><Badge color={e.severity === "critical" || e.severity === "high" ? "red" : e.severity === "medium" ? "amber" : "green"}>{e.severity}</Badge></td>
                    <td className="py-2 text-silver whitespace-nowrap">{new Date(e.timestamp).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="text-[11px] text-silver/70 mt-3">Distances and proximity events in seeded records are demonstration values. Camera calibration is not configured, so image-space distances are not converted to metres.</div>
      </Card>
    </div>
  );
}
