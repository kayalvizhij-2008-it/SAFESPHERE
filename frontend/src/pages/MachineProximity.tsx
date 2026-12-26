import React, { useEffect, useState } from "react";
import * as api from "../lib/api";
import { useAnalysis } from "../context/AnalysisContext";
import { Card, Title, Sub, PageHeader } from "../components/ui";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";

export default function MachineProximity() {
  const { mode, active } = useAnalysis();
  const [events, setEvents] = useState<any[]>([]);
  const [machines, setMachines] = useState<any[]>([]);
  useEffect(() => {
    api.get("/events?kind=proximity&limit=200").then(setEvents).catch(() => {});
    api.get("/machines").then(setMachines).catch(() => {});
  }, []);

  const byMachine = React.useMemo(() => {
    const c: Record<string, number> = {};
    events.forEach((e) => { const m = e.meta?.machine || "unknown"; c[m] = (c[m] || 0) + 1; });
    return Object.entries(c).map(([k, v]) => ({ name: k, value: v }));
  }, [events]);

  return (
    <div className="p-6 space-y-4">
      <PageHeader eyebrow="Machine Proximity" title="Machine Proximity" subtitle="Worker-to-machine proximity monitoring. Distances are estimates unless calibrated." />
      {mode === "video" && active?.status === "completed" && (
        <Card className="border-gold/20"><div className="text-xs text-gold">Video Analysis Mode · Machine clearance is not measured for uploaded video. Showing close-proximity findings from the clip: {active.events?.filter((e:any)=>e.kind==="proximity").length ?? 0} proximity event(s).</div></Card>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <div className="font-display font-semibold mb-3">Events by Machine</div>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={byMachine}>
              <XAxis dataKey="name" /><YAxis /><Tooltip contentStyle={{ background: "#202226", border: "1px solid #333" }} />
              <Bar dataKey="value" fill="#F47738" />
            </BarChart>
          </ResponsiveContainer>
        </Card>
        <Card>
          <div className="font-display font-semibold mb-3">Machines</div>
          <div className="space-y-2">
            {machines.map((m) => (
              <div key={m.id} className="p-2 bg-obsidian/40 rounded border border-white/5 text-sm flex justify-between">
                <span>{m.name} ({m.type})</span>
                <span className="text-steel">{m.status}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
      <Card>
        <div className="font-display font-semibold mb-3">Recent Proximity Events</div>
        <div className="space-y-2 max-h-72 overflow-y-auto scrollbar-thin">
          {events.slice(0, 25).map((e) => (
            <div key={e.id} className="p-2 bg-obsidian/40 rounded border border-white/5 text-sm">
              <div className="flex justify-between"><span>{e.tracking_id} near {e.meta?.machine}</span><span className="text-steel text-xs">{e.meta?.distance} {e.meta?.unit}</span></div>
              <div className="text-xs text-steel">{e.zone_id} • {e.camera_id} • {new Date(e.timestamp).toLocaleString()}</div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
