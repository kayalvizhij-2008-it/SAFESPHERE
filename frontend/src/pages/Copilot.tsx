import React, { useState } from "react";
import * as api from "../lib/api";
import { Card, Title, Sub, Button } from "../components/ui";

export default function Copilot() {
  const [q, setQ] = useState("");
  const [history, setHistory] = useState<{ q: string; a: string; ev: any[] }[]>([]);
  const ask = async () => {
    if (!q.trim()) return;
    const r = await api.post("/copilot", { question: q });
    setHistory((h) => [{ q, a: r.answer, ev: r.evidence || [] }, ...h]);
    setQ("");
  };
  return (
    <div className="p-6 space-y-4">
      <div><Title>SafeSphere Copilot</Title><Sub>Ask questions about your facility safety data.</Sub></div>
      <Card>
        <div className="flex gap-2">
          <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && ask()} placeholder="e.g. Which zone has the highest risk?" className="flex-1 bg-obsidian border border-white/10 rounded px-3 py-2 text-sm" />
          <Button onClick={ask}>Ask</Button>
        </div>
      </Card>
      <div className="space-y-3">
        {history.map((h, i) => (
          <Card key={i}>
            <div className="text-sm font-medium text-amber mb-2">Q: {h.q}</div>
            <div className="text-sm mb-2">{h.a}</div>
            {h.ev.length > 0 && (
              <div className="text-xs text-steel">Evidence: {h.ev.map((e) => `${e.type}:${e.id}`).join(", ")}</div>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}
