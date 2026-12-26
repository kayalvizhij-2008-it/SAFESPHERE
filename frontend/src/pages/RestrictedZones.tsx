import React, { useEffect, useState } from "react";
import * as api from "../lib/api";
import { useAnalysis } from "../context/AnalysisContext";
import { Card, Title, Sub, Badge, PageHeader } from "../components/ui";

export default function RestrictedZones() {
  const { mode, active } = useAnalysis();
  const [zones, setZones] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  useEffect(() => {
    api.get("/zones?siteId=SITE-01").then(setZones).catch(() => {});
    api.get("/events?kind=zone&limit=100").then(setEvents).catch(() => {});
  }, []);

  return (
    <div className="p-6 space-y-4">
      <PageHeader eyebrow="Restricted Zones" title="Restricted Zones" subtitle="Configured hazard zones and entry events." />
      {mode === "video" && active?.status === "completed" && (
        <Card className="border-gold/20"><div className="text-xs text-gold">Video Analysis Mode · No zone mapping exists for uploaded video. Showing live facility zones only; video findings are not tied to zones.</div></Card>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {zones.map((z) => (
          <Card key={z.id}>
            <div className="flex items-center justify-between mb-2">
              <div className="font-display font-semibold">{z.name}</div>
              <Badge color={z.status === "critical" ? "red" : z.status === "warning" ? "amber" : "steel"}>{z.status}</Badge>
            </div>
            <div className="text-xs text-steel space-y-1">
              <div>ID: {z.id} • Kind: {z.kind}</div>
              <div>Risk: {z.risk_score} • Workers: {z.workers}</div>
              <div>Polygon vertices: {z.polygon?.length}</div>
            </div>
          </Card>
        ))}
      </div>
      <Card>
        <div className="font-display font-semibold mb-3">Zone Entry Events</div>
        <div className="space-y-2 max-h-80 overflow-y-auto scrollbar-thin">
          {events.slice(0, 30).map((e) => (
            <div key={e.id} className="p-2 bg-obsidian/40 rounded border border-white/5 text-sm">
              <div className="flex justify-between"><span>{e.tracking_id} entered {e.zone_id}</span><span className="text-steel text-xs">{e.severity}</span></div>
              <div className="text-xs text-steel">{e.camera_id} • {new Date(e.timestamp).toLocaleString()} • {e.meta?.durationSec}s</div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
