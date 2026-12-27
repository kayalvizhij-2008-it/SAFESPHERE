import React, { useEffect, useMemo, useState } from "react";
import * as api from "../lib/api";
import { useAnalysis } from "../context/AnalysisContext";
import { Card, PageHeader, DemoTag, Kpi } from "../components/ui";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, LineChart,
  Pie, PieChart, PolarAngleAxis, PolarGrid, Radar, RadarChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";

const DEMO_WEEK = [
  { day: "Mon", score: 82, ppe: 91, hazards: 14, low: 8, moderate: 4, high: 2, response: 8.4, near: 42, ergonomics: 31, ppeRisk: 27, environment: 18 },
  { day: "Tue", score: 84, ppe: 92, hazards: 11, low: 6, moderate: 4, high: 1, response: 7.8, near: 37, ergonomics: 28, ppeRisk: 24, environment: 16 },
  { day: "Wed", score: 81, ppe: 90, hazards: 17, low: 9, moderate: 6, high: 2, response: 9.1, near: 51, ergonomics: 34, ppeRisk: 31, environment: 22 },
  { day: "Thu", score: 86, ppe: 93, hazards: 10, low: 6, moderate: 3, high: 1, response: 7.2, near: 33, ergonomics: 25, ppeRisk: 21, environment: 14 },
  { day: "Fri", score: 88, ppe: 94, hazards: 9, low: 5, moderate: 3, high: 1, response: 6.8, near: 29, ergonomics: 23, ppeRisk: 19, environment: 13 },
  { day: "Sat", score: 85, ppe: 92, hazards: 12, low: 7, moderate: 4, high: 1, response: 7.5, near: 36, ergonomics: 29, ppeRisk: 23, environment: 17 },
  { day: "Sun", score: 87, ppe: 94, hazards: 8, low: 5, moderate: 2, high: 1, response: 6.5, near: 25, ergonomics: 20, ppeRisk: 17, environment: 12 },
];
const DEPTS = [
  { name: "Assembly", ppe: 96, incidents: 2, score: 91 }, { name: "Warehouse", ppe: 92, incidents: 4, score: 84 },
  { name: "Fabrication", ppe: 89, incidents: 3, score: 81 }, { name: "Packaging", ppe: 97, incidents: 1, score: 94 },
  { name: "Maintenance", ppe: 91, incidents: 2, score: 86 },
];
const ZONES = [
  { name: "Assembly A", risk: 28 }, { name: "Loading Bay", risk: 73 }, { name: "CNC Cell", risk: 61 },
  { name: "Paint Line", risk: 44 }, { name: "Warehouse", risk: 52 }, { name: "Packing", risk: 22 },
  { name: "Utilities", risk: 67 }, { name: "Dispatch", risk: 35 }, { name: "Weld Shop", risk: 78 },
  { name: "QA Lab", risk: 19 }, { name: "Tool Room", risk: 31 }, { name: "North Aisle", risk: 48 },
];
const HOUR = Array.from({ length: 12 }, (_, i) => ({ hour: `${String(i * 2).padStart(2, "0")}:00`, events: [2, 3, 2, 5, 8, 6, 9, 7, 5, 8, 4, 2][i], nearMiss: [1, 1, 0, 2, 3, 2, 4, 3, 2, 3, 1, 0][i] }));
const COLORS = ["#D8B26A", "#E89A46", "#D95D4F", "#75A988", "#7E8791"];
const tooltipStyle = { background: "#121419", border: "1px solid rgba(216,178,106,.28)", borderRadius: 8, color: "#F4EFE6", fontSize: 11 };
const axis = { tick: { fill: "#91979D", fontSize: 10 }, axisLine: { stroke: "rgba(255,255,255,.12)" }, tickLine: false };

function ChartCard({ title, subtitle, children, className = "" }: { title: string; subtitle: string; children: React.ReactNode; className?: string }) {
  return <Card className={className}><div className="mb-3"><div className="font-display font-semibold">{title}</div><div className="text-[11px] text-silver mt-1">{subtitle}</div></div>{children}</Card>;
}

export default function Analytics() {
  const { mode, active } = useAnalysis();
  const [events, setEvents] = useState<any[]>([]);
  const [incidents, setIncidents] = useState<any[]>([]);
  const [range, setRange] = useState("7d");
  useEffect(() => {
    api.get("/events?limit=500").then(setEvents).catch(() => {});
    api.get("/incidents?limit=500").then(setIncidents).catch(() => {});
  }, []);
  const usingDemo = events.length === 0;
  const trend = useMemo(() => range === "24h" ? DEMO_WEEK.slice(-1) : range === "30d" ? [...DEMO_WEEK, ...DEMO_WEEK, ...DEMO_WEEK, ...DEMO_WEEK.slice(0, 2)].map((x, i) => ({ ...x, day: `${i + 1}` })) : DEMO_WEEK, [range]);
  const kinds = useMemo(() => {
    if (!events.length) return [{ name: "PPE", value: 36 }, { name: "Proximity", value: 28 }, { name: "Zone entry", value: 18 }, { name: "Ergonomics", value: 12 }, { name: "Other", value: 6 }];
    const counts: Record<string, number> = {}; events.forEach(e => { counts[String(e.kind || "Other")] = (counts[String(e.kind || "Other")] || 0) + 1; });
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [events]);
  const severity = useMemo(() => {
    if (!incidents.length) return trend;
    return trend.map((d, i) => ({ ...d, low: Math.max(1, Math.round(incidents.length / trend.length)), moderate: i % 2 ? 2 : 1, high: i % 3 ? 1 : 2 }));
  }, [incidents, trend]);
  const heatColor = (v: number) => v >= 70 ? "#D95D4F" : v >= 50 ? "#E89A46" : v >= 35 ? "#D8B26A" : "#4B8C69";
  return <div className="p-6 space-y-5 page-rise">
    <PageHeader eyebrow="Safety Analytics" title="Safety Analytics" subtitle="Operational patterns, leading indicators and department comparisons." tag={usingDemo ? <DemoTag label="Demonstration data" title="Charts use clearly labelled illustrative values until facility events are available." /> : undefined} />
    <div className="flex flex-wrap items-center justify-between gap-3"><div className="text-xs text-silver">{usingDemo ? "Illustrative demonstration dataset · not operational measurements" : `${events.length} recorded events · facility data`}</div><label className="text-xs text-silver flex items-center gap-2">Time range<select value={range} onChange={e => setRange(e.target.value)} className="bg-graphite border border-white/10 rounded-control px-3 py-2 text-ivory"><option value="24h">Last 24 hours</option><option value="7d">Last 7 days</option><option value="30d">Last 30 days</option></select></label></div>
    {mode === "video" && active?.status === "completed" && <Card className="border-gold/20"><div className="text-xs text-gold">Video Analysis Mode · {active.events?.length ?? 0} measured finding(s) from “{active.title}”. Facility comparison charts remain {usingDemo ? "demonstration data" : "facility data"}.</div></Card>}
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-3"><Kpi label="Safety score" value="87 / 100" hint="Illustrative weekly index" tag={<DemoTag />} /><Kpi label="PPE compliance" value="93.1%" hint="Department sample" tag={<DemoTag />} /><Kpi label="Hazard observations" value={usingDemo ? "81" : events.length} hint="Selected period" tag={usingDemo ? <DemoTag /> : undefined} /><Kpi label="Avg response" value="7.6 min" hint="Illustrative response time" tag={<DemoTag />} /></div>
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
      <ChartCard title="1. Safety performance over time" subtitle="Composite safety index · score out of 100"><ResponsiveContainer width="100%" height={230}><LineChart data={trend}><CartesianGrid stroke="rgba(255,255,255,.06)" vertical={false}/><XAxis dataKey="day" {...axis}/><YAxis domain={[60,100]} {...axis}/><Tooltip contentStyle={tooltipStyle}/><Line name="Safety score" dataKey="score" stroke="#D8B26A" strokeWidth={2.5} dot={{ r: 3, fill: "#D8B26A" }}/></LineChart></ResponsiveContainer></ChartCard>
      <ChartCard title="2. PPE compliance by department" subtitle="Share of sampled workers meeting PPE requirements"><ResponsiveContainer width="100%" height={230}><BarChart data={DEPTS} layout="vertical" margin={{ left: 8, right: 20 }}><CartesianGrid stroke="rgba(255,255,255,.06)" horizontal={false}/><XAxis type="number" domain={[70,100]} unit="%" {...axis}/><YAxis type="category" dataKey="name" width={82} {...axis}/><Tooltip contentStyle={tooltipStyle}/><Bar name="Compliance" dataKey="ppe" fill="#75A988" radius={[0,4,4,0]}><Cell fill="#D8B26A"/></Bar></BarChart></ResponsiveContainer></ChartCard>
      <ChartCard title="3. Hazard category distribution" subtitle="Share of illustrative observations"><ResponsiveContainer width="100%" height={240}><PieChart><Pie data={kinds} dataKey="value" nameKey="name" innerRadius={58} outerRadius={86} paddingAngle={3}>{kinds.map((_,i)=><Cell key={i} fill={COLORS[i%COLORS.length]}/>)}</Pie><Tooltip contentStyle={tooltipStyle}/><Legend wrapperStyle={{fontSize:11,color:"#A8ADB2"}}/></PieChart></ResponsiveContainer></ChartCard>
      <ChartCard title="4. Incident severity by period" subtitle="Illustrative low, moderate and high severity counts"><ResponsiveContainer width="100%" height={240}><BarChart data={severity}><CartesianGrid stroke="rgba(255,255,255,.06)" vertical={false}/><XAxis dataKey="day" {...axis}/><YAxis {...axis}/><Tooltip contentStyle={tooltipStyle}/><Legend wrapperStyle={{fontSize:11}}/><Bar dataKey="low" stackId="a" fill="#75A988"/><Bar dataKey="moderate" stackId="a" fill="#E89A46"/><Bar dataKey="high" stackId="a" fill="#D95D4F"/></BarChart></ResponsiveContainer></ChartCard>
      <ChartCard title="5. Factory zone risk heatmap" subtitle="Illustrative relative risk index · select zone detail in Digital Twin"><div className="grid grid-cols-3 sm:grid-cols-4 gap-2">{ZONES.map(z=><div key={z.name} className="min-h-[64px] rounded border p-2 flex flex-col justify-between" style={{background:`${heatColor(z.risk)}18`,borderColor:`${heatColor(z.risk)}66`}}><span className="text-[10px] text-ivory/80 truncate">{z.name}</span><span className="text-lg font-semibold tnum" style={{color:heatColor(z.risk)}}>{z.risk}<span className="text-[9px] ml-1">RISK</span></span></div>)}</div><div className="flex gap-3 mt-3 text-[10px] text-silver"><span>● Low</span><span className="text-gold">● Guarded</span><span className="text-amber">● Elevated</span><span className="text-red">● High</span></div></ChartCard>
      <ChartCard title="6. Hourly hazard pattern" subtitle="Illustrative observations across a 24-hour shift"><ResponsiveContainer width="100%" height={210}><AreaChart data={HOUR}><CartesianGrid stroke="rgba(255,255,255,.06)" vertical={false}/><XAxis dataKey="hour" {...axis}/><YAxis {...axis}/><Tooltip contentStyle={tooltipStyle}/><Legend wrapperStyle={{fontSize:11}}/><Area type="monotone" dataKey="events" name="Observations" stroke="#D8B26A" fill="#D8B26A" fillOpacity={.18}/><Area type="monotone" dataKey="nearMiss" name="Near miss indicators" stroke="#D95D4F" fill="#D95D4F" fillOpacity={.10}/></AreaChart></ResponsiveContainer></ChartCard>
      <ChartCard title="7. Worker safety compliance" subtitle="Compliance index by department · illustrative sample"><ResponsiveContainer width="100%" height={220}><BarChart data={DEPTS}><CartesianGrid stroke="rgba(255,255,255,.06)" vertical={false}/><XAxis dataKey="name" {...axis}/><YAxis domain={[70,100]} {...axis}/><Tooltip contentStyle={tooltipStyle}/><Bar dataKey="ppe" name="PPE compliance" fill="#75A988" radius={[4,4,0,0]}/><Bar dataKey="score" name="Safety index" fill="#D8B26A" radius={[4,4,0,0]}/><Legend wrapperStyle={{fontSize:11}}/></BarChart></ResponsiveContainer></ChartCard>
      <ChartCard title="8. Incident response performance" subtitle="Mean time to acknowledge · minutes · illustrative sample"><ResponsiveContainer width="100%" height={220}><LineChart data={trend}><CartesianGrid stroke="rgba(255,255,255,.06)" vertical={false}/><XAxis dataKey="day" {...axis}/><YAxis unit="m" {...axis}/><Tooltip contentStyle={tooltipStyle}/><Line dataKey="response" name="Response time" stroke="#E89A46" strokeWidth={2.5} dot={{r:3}}/></LineChart></ResponsiveContainer></ChartCard>
      <ChartCard title="9. Hazard category comparison" subtitle="Relative exposure dimensions · illustrative 0–100 index"><ResponsiveContainer width="100%" height={230}><RadarChart data={[{subject:"Machine proximity",score:64},{subject:"Ergonomics",score:48},{subject:"PPE",score:39},{subject:"Environment",score:33},{subject:"Restricted zones",score:52}]}><PolarGrid stroke="rgba(255,255,255,.12)"/><PolarAngleAxis dataKey="subject" tick={{fill:"#A8ADB2",fontSize:10}}/><Radar name="Relative risk" dataKey="score" stroke="#D8B26A" fill="#D8B26A" fillOpacity={.22}/><Tooltip contentStyle={tooltipStyle}/></RadarChart></ResponsiveContainer></ChartCard>
      <ChartCard title="10. Monthly incident statistics" subtitle="Illustrative incident count and department ranking"><ResponsiveContainer width="100%" height={230}><ComposedChart data={DEPTS}><CartesianGrid stroke="rgba(255,255,255,.06)" vertical={false}/><XAxis dataKey="name" {...axis}/><YAxis yAxisId="left" {...axis}/><YAxis yAxisId="right" orientation="right" domain={[70,100]} {...axis}/><Tooltip contentStyle={tooltipStyle}/><Legend wrapperStyle={{fontSize:11}}/><Bar yAxisId="left" dataKey="incidents" name="Incidents" fill="#D95D4F" radius={[3,3,0,0]}/><Line yAxisId="right" dataKey="score" name="Safety ranking" stroke="#D8B26A" strokeWidth={2}/></ComposedChart></ResponsiveContainer></ChartCard>
    </div>
    <Card><div className="font-display font-semibold mb-2">Reading this dashboard</div><p className="text-xs text-silver leading-relaxed">Demonstration values are for interface review and are not validated industrial statistics or model forecasts. Once facility events are available, the event category chart and event count use API records; remaining illustrative comparison values stay labelled.</p></Card>
  </div>;
}
