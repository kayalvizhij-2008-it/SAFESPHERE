import React, { useEffect, useState } from "react";
import * as api from "../lib/api";
import { Card, Title, Sub, PageHeader } from "../components/ui";

export default function Compliance() {
  const [settings, setSettings] = useState<any>({});
  useEffect(() => { api.get("/settings").then(setSettings).catch(() => {}); }, []);
  return (
    <div className="p-6 space-y-4">
      <PageHeader eyebrow="Compliance" title="Compliance Center" subtitle="Safety policies, thresholds and audit configuration." />
      <Card>
        <div className="font-display font-semibold mb-3">Current Settings</div>
        <pre className="text-xs text-steel bg-obsidian/40 p-3 rounded overflow-auto">{JSON.stringify(settings, null, 2)}</pre>
      </Card>
      <Card>
        <div className="font-display font-semibold mb-3">Audit Log</div>
        <AuditList />
      </Card>
    </div>
  );
}

function AuditList() {
  const [rows, setRows] = useState<any[]>([]);
  useEffect(() => { api.get("/audit").then(setRows).catch(() => {}); }, []);
  return (
    <div className="space-y-1 max-h-64 overflow-y-auto scrollbar-thin">
      {rows.map((r) => (
        <div key={r.id} className="text-xs text-steel border-l-2 border-amber/30 pl-3 py-1">
          <span className="text-ivory">{r.actor}</span> {r.action} on {r.target} — {r.note} <span className="text-steel/60">({r.ts})</span>
        </div>
      ))}
    </div>
  );
}
