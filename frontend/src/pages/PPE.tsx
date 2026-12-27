import React, { useEffect, useState } from "react";
import * as api from "../lib/api";
import { useAnalysis } from "../context/AnalysisContext";
import { Card, Title, Sub, PageHeader, DemoTag, Badge } from "../components/ui";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line } from "recharts";

const DEMO_PPE = [{name:"Assembly", helmet:97, vest:95, gloves:91, footwear:96}, {name:"Warehouse", helmet:94, vest:92, gloves:88, footwear:95}, {name:"Fabrication", helmet:91, vest:89, gloves:94, footwear:90}, {name:"Packaging", helmet:98, vest:97, gloves:90, footwear:97}, {name:"Maintenance", helmet:93, vest:91, gloves:92, footwear:94}];
const DEMO_HISTORY = [{time:"08:42", zone:"Loading Bay", item:"Safety vest", severity:"medium"}, {time:"09:16", zone:"CNC Cell", item:"Protective gloves", severity:"high"}, {time:"10:05", zone:"Assembly A", item:"Helmet", severity:"high"}, {time:"11:31", zone:"Warehouse", item:"Safety glasses", severity:"low"}];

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
  const demo = events.length === 0;
  const chartData = missingCounts.length ? missingCounts : [{name:"Helmet",value:4},{name:"Vest",value:3},{name:"Gloves",value:2},{name:"Footwear",value:1}];

  return (
    <div className="p-6 space-y-4">
      <PageHeader eyebrow="PPE Intelligence" title="PPE Intelligence" subtitle="Helmet, vest, gloves and footwear compliance tracking." tag={demo ? <DemoTag label="Demonstration data" /> : undefined} />
      {caps && !caps.ppe_detection?.available && (
        <Card className="border-amber/30">
          <div className="text-sm text-amber font-medium">PPE model unavailable</div>
          <div className="text-xs text-silver mt-1">PPE detection requires a trained model on the server. Add backend/models/ppe_yolo11s.onnx to enable it. Live facility PPE events are shown when available.</div>
        </Card>
      )}
      {caps?.ppe_detection?.available && (
        <Card>
          <div className="text-xs text-silver">
            <span className="text-ivory">{caps.ppe_detection.model}</span> · Dataset: {caps.ppe_detection.dataset} · Licence: {caps.ppe_detection.license}
          </div>
        </Card>
      )}
      {mode === "video" && active?.status === "completed" && (
        <Card className="border-gold/20">
          <div className="text-xs text-gold">
            Video Analysis Mode · {caps?.ppe_detection?.available
              ? `PPE detection ran on this clip. Video findings: ${(active.events || []).filter((e: any) => e.kind === "ppe").length}.`
              : "PPE model unavailable. Uploaded video did not report PPE."}
            {" "}Facility events below are from the live database.
          </div>
        </Card>
      )}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card><div className="text-xs text-steel">PPE Events {demo && <DemoTag />}</div><div className="text-3xl font-display font-bold mt-2">{demo ? 10 : events.length}</div></Card>
        <Card><div className="text-xs text-steel">High Severity {demo && <DemoTag />}</div><div className="text-3xl font-display font-bold mt-2">{demo ? 2 : events.filter((e) => e.severity === "high" || e.severity === "critical").length}</div></Card>
        <Card><div className="text-xs text-steel">Workers Observed {demo && <DemoTag />}</div><div className="text-3xl font-display font-bold mt-2">{demo ? 126 : new Set(events.map((e) => e.tracking_id)).size}</div></Card>
      </div>
      <Card><div className="font-display font-semibold mb-3">Department PPE compliance {demo && <DemoTag />}</div><ResponsiveContainer width="100%" height={220}><BarChart data={DEMO_PPE}><XAxis dataKey="name"/><YAxis domain={[70,100]} unit="%"/><Tooltip contentStyle={{background:"#202226",border:"1px solid #333"}}/><Bar dataKey="helmet" name="Helmet" fill="#D8B26A"/><Bar dataKey="vest" name="Vest" fill="#75A988"/><Bar dataKey="gloves" name="Gloves" fill="#E89A46"/><Bar dataKey="footwear" name="Footwear" fill="#92979D"/></BarChart></ResponsiveContainer></Card>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <div className="font-display font-semibold mb-3">Missing PPE Distribution</div>
          <ResponsiveContainer width="100%" height={260}>
            <PieChart>
              <Pie data={chartData} dataKey="value" nameKey="name" outerRadius={90} label>
                {chartData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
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
            {demo && DEMO_HISTORY.map((e) => <div key={e.time} className="p-2 bg-obsidian/40 rounded border border-white/5 text-sm"><div className="flex justify-between"><span>{e.item} · {e.zone}</span><span className="text-amber text-xs">{e.severity.toUpperCase()}</span></div><div className="text-xs text-steel">DEMO event · {e.time} · review required</div></div>)}
            {!demo && events.length === 0 && <div className="text-xs text-silver">No recorded PPE violations for this period.</div>}
          </div>
        </Card>
      </div>
      <Card><div className="font-display font-semibold mb-2">Compliance trend {demo && <DemoTag />}</div><div className="text-[11px] text-silver mb-2">Illustrative weekly helmet and vest compliance</div><ResponsiveContainer width="100%" height={180}><LineChart data={[{day:"Mon",helmet:93,vest:90},{day:"Tue",helmet:94,vest:92},{day:"Wed",helmet:92,vest:91},{day:"Thu",helmet:95,vest:93},{day:"Fri",helmet:96,vest:94},{day:"Sat",helmet:94,vest:92},{day:"Sun",helmet:97,vest:95}]}><XAxis dataKey="day"/><YAxis domain={[80,100]} unit="%"/><Tooltip contentStyle={{background:"#202226",border:"1px solid #333"}}/><Line dataKey="helmet" stroke="#D8B26A" strokeWidth={2}/><Line dataKey="vest" stroke="#75A988" strokeWidth={2}/></LineChart></ResponsiveContainer></Card>
    </div>
  );
}
