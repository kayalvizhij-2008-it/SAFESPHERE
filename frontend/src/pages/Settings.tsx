import React, { useEffect, useState } from "react";
import * as api from "../lib/api";
import { Card, Title, Sub, Button, PageHeader } from "../components/ui";

export default function Settings() {
  const [settings, setSettings] = useState<any>({});
  const [key, setKey] = useState("demo_mode");
  const [val, setVal] = useState("true");
  useEffect(() => { api.get("/settings").then(setSettings).catch(() => {}); }, []);
  const save = async () => {
    await api.put(`/settings/${key}`, { value: val });
    const s = await api.get("/settings");
    setSettings(s);
  };
  const replay = async () => { await api.post("/demo/replay"); alert("Demo replay started"); };
  return (
    <div className="p-6 space-y-4">
      <PageHeader eyebrow="Settings" title="Settings" subtitle="Facility, camera, zone and system configuration." />
      <Card>
        <div className="font-display font-semibold mb-3">Configuration</div>
        <pre className="text-xs text-steel bg-obsidian/40 p-3 rounded overflow-auto mb-4">{JSON.stringify(settings, null, 2)}</pre>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input value={key} onChange={(e) => setKey(e.target.value)} placeholder="key" className="bg-obsidian border border-white/10 rounded px-3 py-2 text-sm" />
          <input value={val} onChange={(e) => setVal(e.target.value)} placeholder="value" className="bg-obsidian border border-white/10 rounded px-3 py-2 text-sm" />
          <Button onClick={save}>Save Setting</Button>
        </div>
      </Card>
      <Card>
        <div className="font-display font-semibold mb-3">Demonstration Mode</div>
        <p className="text-sm text-steel mb-3">Replay a deterministic safety scenario across the platform.</p>
        <Button onClick={replay}>Start Demo Replay</Button>
      </Card>
    </div>
  );
}
