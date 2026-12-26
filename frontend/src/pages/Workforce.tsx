import React, { useEffect, useState } from "react";
import * as api from "../lib/api";
import { Card, Title, Sub, PageHeader } from "../components/ui";

export default function Workforce() {
  const [workers, setWorkers] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  useEffect(() => {
    api.get("/workers").then(setWorkers).catch(() => {});
    api.get("/events?limit=500").then(setEvents).catch(() => {});
  }, []);

  const violationsByWorker = React.useMemo(() => {
    const c: Record<string, number> = {};
    events.forEach((e) => { if (e.tracking_id) c[e.tracking_id] = (c[e.tracking_id] || 0) + 1; });
    return Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 15);
  }, [events]);

  return (
    <div className="p-6 space-y-4">
      <PageHeader eyebrow="Workforce" title="Workforce Safety" subtitle="Privacy-preserving worker tracking and compliance history." />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <div className="font-display font-semibold mb-3">Workers ({workers.length})</div>
          <div className="space-y-2 max-h-96 overflow-y-auto scrollbar-thin">
            {workers.map((w) => (
              <div key={w.id} className="p-2 bg-obsidian/40 rounded border border-white/5 text-sm flex justify-between">
                <span>{w.tracking_id} ({w.id})</span>
                <span className="text-steel">Zone {w.zone_id} • Helmet {w.helmet ? "✓" : "✗"} • Vest {w.vest ? "✓" : "✗"}</span>
              </div>
            ))}
          </div>
        </Card>
        <Card>
          <div className="font-display font-semibold mb-3">Top Violation Frequency</div>
          <div className="space-y-2">
            {violationsByWorker.map(([tid, n]) => (
              <div key={tid} className="flex items-center gap-3">
                <span className="text-sm w-16">{tid}</span>
                <div className="flex-1 bg-obsidian/40 rounded h-2 overflow-hidden">
                  <div className="bg-amber h-full" style={{ width: `${Math.min(100, (n / (violationsByWorker[0]?.[1] || 1)) * 100)}%` }} />
                </div>
                <span className="text-xs text-steel w-8 text-right">{n}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
