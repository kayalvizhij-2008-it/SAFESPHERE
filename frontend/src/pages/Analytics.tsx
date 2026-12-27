import React, { useCallback, useEffect, useState } from "react";
import * as api from "../lib/api";
import { useAnalysis } from "../context/AnalysisContext";
import { Card, PageHeader, DemoTag, Kpi, Button, Spinner, Badge, Empty } from "../components/ui";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, LineChart,
  Pie, PieChart, PolarAngleAxis, PolarGrid, Radar, RadarChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";

const COLORS = ["#D8B26A", "#E89A46", "#D95D4F", "#75A988", "#7E8791", "#8E7CC3"];
const tooltipStyle = { background: "#121419", border: "1px solid rgba(216,178,106,.28)", borderRadius: 8, color: "#F4EFE6", fontSize: 11 };
const axis = { tick: { fill: "#91979D", fontSize: 10 }, axisLine: { stroke: "rgba(255,255,255,.12)" }, tickLine: false };

function ChartCard({ title, subtitle, children, className = "" }: { title: string; subtitle: string; children: React.ReactNode; className?: string }) {
  return (
    <Card className={className}>
      <div className="mb-3">
        <div className="font-display font-semibold">{title}</div>
        <div className="text-[11px] text-silver mt-1">{subtitle}</div>
      </div>
      {children}
    </Card>
  );
}

function ChartSkeleton() {
  return <div className="h-[230px] rounded-[12px] bg-white/[0.03] border border-white/5 animate-pulse" />;
}

export default function Analytics() {
  const { mode, active } = useAnalysis();
  const [range, setRange] = useState("7d");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  const load = useCallback(() => {
    setLoading(true);
    setErr("");
    api.get(`/analytics/summary?range=${range}`)
      .then(setData)
      .catch((e: any) => setErr(e?.message || "Could not load analytics."))
      .finally(() => setLoading(false));
  }, [range]);

  useEffect(() => { load(); }, [load]);

  const isDemo = data?.dataOrigin === "demo_seed";
  const totals = data?.totals || {};
  const buckets = data?.buckets || [];
  const ppeByZone = data?.ppeByZone || [];
  const zoneRisk = data?.zoneRisk || [];
  const kinds = data?.kinds || [];
  const hourly = data?.hourly || [];
  const radar = data?.radar || [];

  const heatColor = (v: number) => (v >= 70 ? "#D95D4F" : v >= 50 ? "#E89A46" : v >= 35 ? "#D8B26A" : "#4B8C69");

  return (
    <div className="p-6 space-y-5 page-rise">
      <PageHeader
        eyebrow="Safety Analytics"
        title="Safety Analytics"
        subtitle="Operational patterns, leading indicators and zone comparisons computed from stored facility records."
        tag={data ? (isDemo ? <DemoTag label="Seeded demo records" title="Facility records come from the demonstration seed set." /> : <Badge color="green">Live records</Badge>) : undefined}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-silver">
          {loading ? "Loading analytics…" : data ? `${totals.events ?? 0} events · ${totals.incidents ?? 0} incidents in the selected period${isDemo ? " · seeded demonstration data" : ""}` : "Analytics unavailable"}
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs text-silver flex items-center gap-2">
            Time range
            <select value={range} onChange={(e) => setRange(e.target.value)} className="field !w-auto !py-1.5 !px-2.5 !text-xs">
              <option value="24h">Last 24 hours</option>
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
            </select>
          </label>
          <Button size="sm" variant="secondary" onClick={load} disabled={loading}>{loading ? <Spinner /> : null} Refresh</Button>
        </div>
      </div>

      {mode === "video" && active?.status === "completed" && (
        <Card className="border-gold/20">
          <div className="text-xs text-gold">
            Video Analysis Mode · {active.events?.length ?? 0} finding(s) from “{active.title}”. Charts below are computed from facility records; clip findings are listed on Video Intelligence.
          </div>
        </Card>
      )}

      {err && (
        <Card className="border-critical/30">
          <div className="text-sm text-[#ff8a95]">{err}</div>
          <div className="mt-2"><Button size="sm" variant="secondary" onClick={load}>Retry</Button></div>
        </Card>
      )}

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <Kpi label="Facility risk index" value={loading ? "…" : `${totals.riskScore ?? "—"} / 100`} hint={loading ? "" : `${totals.riskCategory ?? "—"} · weighted from stored events`} accent="amber" tag={isDemo ? <DemoTag /> : undefined} />
        <Kpi label="PPE compliance" value={loading ? "…" : totals.ppeCompliance != null ? `${totals.ppeCompliance}%` : "—"} hint="Stored workers with helmet + vest" accent="green" tag={isDemo ? <DemoTag /> : undefined} />
        <Kpi label="Event observations" value={loading ? "…" : totals.events ?? "—"} hint="Selected period" tag={isDemo ? <DemoTag /> : undefined} />
        <Kpi label="Open incidents" value={loading ? "…" : totals.openIncidents ?? "—"} hint="Detected, acknowledged or investigating" accent="red" tag={isDemo ? <DemoTag /> : undefined} />
      </div>

      {loading && !data ? (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">{[0, 1, 2, 3].map((i) => <Card key={i}><ChartSkeleton /></Card>)}</div>
      ) : data && (
        <>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <ChartCard title="1. Safety performance over time" subtitle="Safety index = 100 − severity points × 4 · closer to 100 is safer">
              <ResponsiveContainer width="100%" height={230}>
                <LineChart data={buckets}>
                  <CartesianGrid stroke="rgba(255,255,255,.06)" vertical={false} />
                  <XAxis dataKey="label" {...axis} />
                  <YAxis domain={[0, 100]} {...axis} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Line name="Safety index" dataKey="score" stroke="#D8B26A" strokeWidth={2.5} dot={{ r: 3, fill: "#D8B26A" }} />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="2. PPE compliance by zone" subtitle="Share of stored workers with helmet and vest present">
              {ppeByZone.length === 0 ? <Empty>No worker records are assigned to zones.</Empty> : (
                <ResponsiveContainer width="100%" height={230}>
                  <BarChart data={ppeByZone} layout="vertical" margin={{ left: 8, right: 24 }}>
                    <CartesianGrid stroke="rgba(255,255,255,.06)" horizontal={false} />
                    <XAxis type="number" domain={[0, 100]} unit="%" {...axis} />
                    <YAxis type="category" dataKey="name" width={116} {...axis} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar name="Helmet + vest" dataKey="compliance" fill="#75A988" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </ChartCard>

            <ChartCard title="3. Hazard category distribution" subtitle="Share of recorded event observations in the period">
              {kinds.length === 0 ? <Empty>No events recorded in this period.</Empty> : (
                <ResponsiveContainer width="100%" height={240}>
                  <PieChart>
                    <Pie data={kinds} dataKey="value" nameKey="name" innerRadius={58} outerRadius={86} paddingAngle={3}>
                      {kinds.map((_: any, i: number) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend wrapperStyle={{ fontSize: 11, color: "#A8ADB2" }} />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </ChartCard>

            <ChartCard title="4. Event severity by period" subtitle="Low, medium, high and critical observations per bucket">
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={buckets}>
                  <CartesianGrid stroke="rgba(255,255,255,.06)" vertical={false} />
                  <XAxis dataKey="label" {...axis} />
                  <YAxis allowDecimals={false} {...axis} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="low" stackId="a" name="Low" fill="#75A988" />
                  <Bar dataKey="medium" stackId="a" name="Medium" fill="#E89A46" />
                  <Bar dataKey="high" stackId="a" name="High" fill="#D95D4F" />
                  <Bar dataKey="critical" stackId="a" name="Critical" fill="#A8382D" />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="5. Zone risk heatmap" subtitle="Risk score stored for each zone · updated from event and worker records">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {zoneRisk.map((z: any) => (
                  <div key={z.id} className="min-h-[68px] rounded border p-2 flex flex-col justify-between" style={{ background: `${heatColor(z.risk || 0)}18`, borderColor: `${heatColor(z.risk || 0)}66` }}>
                    <span className="text-[10px] text-ivory/80 truncate" title={z.name}>{z.name}</span>
                    <span className="text-lg font-semibold tnum" style={{ color: heatColor(z.risk || 0) }}>{z.risk}<span className="text-[9px] ml-1">RISK</span></span>
                  </div>
                ))}
              </div>
              <div className="flex gap-3 mt-3 text-[10px] text-silver"><span className="text-success">● Low</span><span className="text-gold">● Guarded</span><span className="text-amber">● Elevated</span><span className="text-red">● High</span></div>
            </ChartCard>

            <ChartCard title="6. Hourly hazard pattern" subtitle="Recorded events and incidents by time of day (stored timestamps)">
              <ResponsiveContainer width="100%" height={210}>
                <AreaChart data={hourly}>
                  <CartesianGrid stroke="rgba(255,255,255,.06)" vertical={false} />
                  <XAxis dataKey="hour" {...axis} />
                  <YAxis allowDecimals={false} {...axis} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Area type="monotone" dataKey="events" name="Events" stroke="#D8B26A" fill="#D8B26A" fillOpacity={0.18} />
                  <Area type="monotone" dataKey="incidents" name="Incidents" stroke="#D95D4F" fill="#D95D4F" fillOpacity={0.1} />
                </AreaChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="7. PPE item compliance by zone" subtitle="Helmet and vest separately · stored worker records">
              {ppeByZone.length === 0 ? <Empty>No worker records are assigned to zones.</Empty> : (
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={ppeByZone}>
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
            </ChartCard>

            <ChartCard title="8. Incident response performance" subtitle="Mean time to acknowledge alerts">
              <div className="h-[200px] flex flex-col items-center justify-center text-center gap-2 border border-dashed border-white/10 rounded-[12px] p-5">
                <Badge color="steel">Not measured</Badge>
                <div className="text-sm text-ivory">Response time is not tracked</div>
                <div className="text-xs text-silver max-w-sm leading-relaxed">{data.responseNote}</div>
              </div>
            </ChartCard>

            <ChartCard title="9. Risk dimensions" subtitle="Severity, likelihood, exposure and persistence · 0–100 scale">
              <ResponsiveContainer width="100%" height={230}>
                <RadarChart data={radar}>
                  <PolarGrid stroke="rgba(255,255,255,.12)" />
                  <PolarAngleAxis dataKey="subject" tick={{ fill: "#A8ADB2", fontSize: 10 }} />
                  <Radar name="Risk dimension" dataKey="value" stroke="#D8B26A" fill="#D8B26A" fillOpacity={0.22} />
                  <Tooltip contentStyle={tooltipStyle} />
                </RadarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="10. Events and incidents per period" subtitle="Recorded observations versus raised incidents">
              <ResponsiveContainer width="100%" height={230}>
                <ComposedChart data={buckets}>
                  <CartesianGrid stroke="rgba(255,255,255,.06)" vertical={false} />
                  <XAxis dataKey="label" {...axis} />
                  <YAxis allowDecimals={false} {...axis} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="events" name="Events" fill="#D8B26A" radius={[3, 3, 0, 0]} />
                  <Line dataKey="incidents" name="Incidents" stroke="#D95D4F" strokeWidth={2.2} dot={{ r: 2.5 }} />
                </ComposedChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>

          <Card>
            <div className="font-display font-semibold mb-2">How these numbers are calculated</div>
            <ul className="text-xs text-silver leading-relaxed list-disc pl-5 space-y-1">
              <li>{data.methods?.safetyScore}</li>
              <li>{data.methods?.ppeCompliance}</li>
              <li>{data.methods?.riskScore}</li>
              <li>Incident response time is not measured because no acknowledgement timestamps are stored.</li>
              {isDemo && <li>Facility records are seeded demonstration data, not real-world measurements. Video findings carry their own measured/model metadata.</li>}
            </ul>
          </Card>
        </>
      )}
    </div>
  );
}
