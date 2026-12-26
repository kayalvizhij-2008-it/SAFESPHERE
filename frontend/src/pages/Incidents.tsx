import React, { useEffect, useState } from "react";
import * as api from "../lib/api";
import { useAnalysis } from "../context/AnalysisContext";
import { Card, Title, Sub, Button, Badge, PageHeader } from "../components/ui";

export default function Incidents() {
  const { mode, active } = useAnalysis();
  const [incidents, setIncidents] = useState<any[]>([]);
  const [selected, setSelected] = useState<any>(null);
  const [note, setNote] = useState("");

  const load = () => api.get("/incidents").then(setIncidents).catch(() => {});
  useEffect(() => { load(); }, []);

  const update = async (status: string) => {
    if (!selected) return;
    await api.put(`/incidents/${selected.id}`, { status, note: note || undefined, actor: "Ravi Kumar" });
    setNote("");
    await load();
    const u = await api.get(`/incidents/${selected.id}`);
    setSelected(u);
  };

  return (
    <div className="p-6 space-y-4">
      <PageHeader eyebrow="Incident Intelligence" title="Incident Intelligence" subtitle="Traceable incident workflow and evidence." />
      {mode === "video" && active?.status === "completed" && (
        <Card className="border-gold/20">
          <div className="text-xs text-gold mb-2">Video Analysis Mode · findings for review ({active.events?.length ?? 0})</div>
          <div className="space-y-1 max-h-40 overflow-y-auto scrollbar-thin">
            {(active.events || []).map((ev: any) => (
              <div key={ev.id} className="text-xs text-silver border-l-2 border-gold/40 pl-2 py-0.5">
                {ev.frameTime?.toFixed?.(1)}s · {ev.title} · {ev.reviewStatus}
              </div>
            ))}
          </div>
        </Card>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-1 space-y-2 max-h-[70vh] overflow-y-auto scrollbar-thin">
          {incidents.map((inc) => (
            <div key={inc.id} onClick={() => setSelected(inc)} className={`p-3 rounded border cursor-pointer ${selected?.id === inc.id ? "border-amber/40 bg-amber/5" : "border-white/5 bg-graphite/40"}`}>
              <div className="flex justify-between"><span className="text-sm font-medium">{inc.title}</span><Badge color={inc.severity === "critical" ? "red" : inc.severity === "high" ? "amber" : "steel"}>{inc.severity}</Badge></div>
              <div className="text-xs text-steel mt-1">{inc.id} • {inc.status} • {new Date(inc.timestamp).toLocaleString()}</div>
            </div>
          ))}
        </div>
        <div className="lg:col-span-2">
          {selected ? (
            <Card>
              <div className="font-display font-semibold text-lg mb-2">{selected.title}</div>
              <div className="grid grid-cols-2 gap-2 text-sm mb-4">
                <div><span className="text-steel">ID:</span> {selected.id}</div>
                <div><span className="text-steel">Status:</span> {selected.status}</div>
                <div><span className="text-steel">Zone:</span> {selected.zone_id}</div>
                <div><span className="text-steel">Camera:</span> {selected.camera_id}</div>
                <div><span className="text-steel">Tracking:</span> {selected.tracking_id}</div>
                <div><span className="text-steel">Time:</span> {new Date(selected.timestamp).toLocaleString()}</div>
              </div>
              <div className="text-sm mb-4">{selected.description}</div>
              <div className="flex flex-wrap gap-2 mb-4">
                {["reviewed", "acknowledged", "assigned", "resolved", "closed"].map((s) => (
                  <Button key={s} variant="secondary" onClick={() => update(s)}>{s}</Button>
                ))}
              </div>
              <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Investigation note..." className="w-full bg-obsidian border border-white/10 rounded px-3 py-2 text-sm mb-3" />
              <Button onClick={() => update(selected.status)}>Add Note</Button>
              <div className="mt-4">
                <div className="font-display font-semibold mb-2">Audit History</div>
                <div className="space-y-1">
                  {(selected.actions || []).map((a: any, i: number) => (
                    <div key={i} className="text-xs text-steel border-l-2 border-amber/40 pl-3 py-1">
                      <span className="text-ivory">{a.actor}</span> — {a.note} <span className="text-steel/60">({new Date(a.ts).toLocaleString()})</span>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          ) : (
            <Card><div className="text-steel">Select an incident to investigate.</div></Card>
          )}
        </div>
      </div>
    </div>
  );
}
