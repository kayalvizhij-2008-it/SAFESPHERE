import React, { useCallback, useEffect, useState } from "react";
import * as api from "../lib/api";
import { useApp } from "../context/AppContext";
import { Card, PageHeader, DemoTag, Badge, Kpi, Button, Spinner, Empty } from "../components/ui";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";

const tooltipStyle = { background: "#121419", border: "1px solid rgba(216,178,106,.28)", borderRadius: 8, color: "#F4EFE6", fontSize: 11 };
const axis = { tick: { fill: "#91979D", fontSize: 10 }, axisLine: { stroke: "rgba(255,255,255,.12)" }, tickLine: false };

export default function Compliance() {
  const { settings, demoMode } = useApp();
  const [audit, setAudit] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [incidents, setIncidents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  const load = useCallback(() => {
    setLoading(true);
    setErr("");
    Promise.all([
      api.get("/audit"),
      api.get("/users"),
      api.get("/analytics/summary?range=30d"),
      api.get("/incidents?limit=500"),
    ])
      .then(([a, u, s, i]) => { setAudit(a || []); setUsers(u || []); setSummary(s); setIncidents(i || []); })
      .catch((e: any) => setErr(e?.message || "Could not load compliance data."))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => { load(); }, [load]);

  const closed = incidents.filter((i: any) => i.status === "resolved" || i.status === "closed").length;
  const resolutionRate = incidents.length ? Math.round((100 * closed) / incidents.length) : 0;
  const ppeByZone = summary?.ppeByZone || [];
  const policy = settings?.ppe_policy || {};
  const ppePct = summary?.totals?.ppeCompliance;

  return (
    <div className="p-6 space-y-5 page-rise">
      <PageHeader
        eyebrow="Compliance"
        title="Compliance Center"
        subtitle="Policy configuration, PPE compliance by zone and the complete audit trail."
        tag={demoMode ? <DemoTag label="Seeded demo records" /> : <Badge color="green">Live records</Badge>}
        actions={<Button size="sm" variant="secondary" onClick={load} disabled={loading}>{loading ? <Spinner /> : null} Refresh</Button>}
      />

      {err && <Card className="border-critical/30"><div className="text-sm text-[#ff8a95]">{err}</div><div className="mt-2"><Button size="sm" variant="secondary" onClick={load}>Retry</Button></div></Card>}

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <Kpi label="PPE compliance" value={loading ? "…" : ppePct != null ? `${ppePct}%` : "—"} hint="Stored workers with helmet + vest" accent="green" tag={demoMode ? <DemoTag /> : undefined} />
        <Kpi label="Incident resolution rate" value={loading ? "…" : `${resolutionRate}%`} hint={`${closed} of ${incidents.length} resolved or closed`} accent="green" tag={demoMode ? <DemoTag /> : undefined} />
        <Kpi label="Open incidents" value={loading ? "…" : incidents.length - closed} hint="Detected, acknowledged or investigating" accent="amber" tag={demoMode ? <DemoTag /> : undefined} />
        <Kpi label="Audit entries" value={loading ? "…" : audit.length} hint="Latest 100 actions" tag={demoMode ? <DemoTag /> : undefined} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <Card>
          <div className="font-display font-semibold mb-1">Active safety policy</div>
          <div className="text-[11px] text-silver mb-3">Thresholds stored in the settings table. Update them on the Settings page.</div>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between p-2.5 bg-obsidian/40 rounded-[10px] border border-white/5"><span className="text-silver">Helmet required</span><Badge color={policy.helmet ? "green" : "steel"}>{policy.helmet ? "Yes" : "No"}</Badge></div>
            <div className="flex justify-between p-2.5 bg-obsidian/40 rounded-[10px] border border-white/5"><span className="text-silver">Safety vest required</span><Badge color={policy.vest ? "green" : "steel"}>{policy.vest ? "Yes" : "No"}</Badge></div>
            <div className="flex justify-between p-2.5 bg-obsidian/40 rounded-[10px] border border-white/5"><span className="text-silver">PPE persistence threshold</span><span className="text-ivory">{String(settings?.ppe_persistence_seconds ?? "—")} s</span></div>
            <div className="flex justify-between p-2.5 bg-obsidian/40 rounded-[10px] border border-white/5"><span className="text-silver">Proximity threshold</span><span className="text-ivory">{String(settings?.proximity_threshold_m ?? "—")} m</span></div>
            <div className="flex justify-between p-2.5 bg-obsidian/40 rounded-[10px] border border-white/5"><span className="text-silver">Demonstration data mode</span><Badge color={settings?.demo_mode === true || settings?.demo_mode === "true" ? "amber" : "green"}>{settings?.demo_mode === true || settings?.demo_mode === "true" ? "On" : "Off"}</Badge></div>
          </div>
        </Card>

        <Card>
          <div className="font-display font-semibold mb-1">PPE compliance by zone</div>
          <div className="text-[11px] text-silver mb-3">Share of stored workers with helmet and vest present (last 30 days view)</div>
          {loading ? <div className="h-[240px] rounded-[12px] bg-white/[0.03] animate-pulse" /> : ppeByZone.length === 0 ? <Empty>No worker records are assigned to zones.</Empty> : (
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={ppeByZone} margin={{ bottom: 8 }}>
                <CartesianGrid stroke="rgba(255,255,255,.06)" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: "#91979D", fontSize: 9 }} interval={0} axisLine={{ stroke: "rgba(255,255,255,.12)" }} tickLine={false} />
                <YAxis domain={[0, 100]} unit="%" {...axis} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="compliance" name="Helmet + vest" fill="#75A988" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Card className="xl:col-span-2">
          <div className="font-display font-semibold mb-1">Audit log</div>
          <div className="text-[11px] text-silver mb-3">Every status change, setting update, camera change and sign-in is recorded.</div>
          {loading ? <div className="flex items-center gap-2 text-sm text-silver"><Spinner /> Loading audit log…</div>
            : audit.length === 0 ? <Empty>No audit entries yet.</Empty> : (
            <div className="max-h-96 overflow-y-auto scrollbar-thin">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-graphite">
                  <tr className="text-silver text-left border-b border-white/10">
                    <th className="py-2 pr-3">Time</th><th className="py-2 pr-3">Actor</th><th className="py-2 pr-3">Action</th><th className="py-2 pr-3">Target</th><th className="py-2">Note</th>
                  </tr>
                </thead>
                <tbody>
                  {audit.map((r: any) => (
                    <tr key={r.id} className="border-b border-white/5">
                      <td className="py-2 pr-3 text-silver whitespace-nowrap">{r.ts ? new Date(r.ts).toLocaleString() : "—"}</td>
                      <td className="py-2 pr-3 text-ivory">{r.actor}</td>
                      <td className="py-2 pr-3"><Badge color="steel">{r.action}</Badge></td>
                      <td className="py-2 pr-3 text-silver font-mono">{r.target}</td>
                      <td className="py-2 text-silver">{r.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card>
          <div className="font-display font-semibold mb-1">Users and roles</div>
          <div className="text-[11px] text-silver mb-3">Seeded accounts. Passwords are never returned by the API.</div>
          <div className="space-y-2">
            {users.map((u: any) => (
              <div key={u.id} className="p-2.5 bg-obsidian/40 rounded-[10px] border border-white/5">
                <div className="text-sm text-ivory">{u.name}</div>
                <div className="text-[11px] text-silver">{u.email}</div>
                <div className="mt-1.5"><Badge color="gold">{u.role}</Badge></div>
              </div>
            ))}
            {!loading && users.length === 0 && <Empty>No users.</Empty>}
          </div>
        </Card>
      </div>
    </div>
  );
}
