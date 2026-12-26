import React, { useState } from "react";
import * as api from "../lib/api";
import { useAnalysis } from "../context/AnalysisContext";
import { Card, Title, Sub, Button, PageHeader, Badge } from "../components/ui";

export default function Copilot() {
  const { mode, active } = useAnalysis();
  const [q, setQ] = useState("");
  const [history, setHistory] = useState<{ q: string; a: string; ev: any[] }[]>([]);
  const videoMode = mode === "video" && active?.status === "completed";
  const ask = async () => {
    if (!q.trim()) return;
    const body: any = { question: q };
    if (videoMode) body.sessionId = active.id;
    const r = await api.post("/copilot", body);
    setHistory((h) => [{ q, a: r.answer, ev: r.evidence || [] }, ...h]);
    setQ("");
  };
  return (
    <div className="p-6 space-y-4">
      <PageHeader eyebrow="AI Copilot" title="SafeSphere Copilot" subtitle="Ask questions about your facility safety data." />
      {videoMode && (
        <div className="flex items-center gap-2 text-xs text-gold">
          <Badge color="gold">Video Analysis Mode</Badge>
          <span>Context: {active.title} ({active.id})</span>
        </div>
      )}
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
              <div className="text-xs text-steel">
                Evidence: {h.ev.map((e: any) => `${e.type || ""}:${e.id || ""}${e.timestamp ? ` @${Number(e.timestamp).toFixed(1)}s` : ""}`).join(", ")}
                {h.ev.some((e: any) => e.evidenceUrl) && (
                  <div className="mt-1 flex flex-wrap gap-2">
                    {h.ev.filter((e: any) => e.evidenceUrl).map((e: any, i: number) => (
                      <a key={i} href={e.evidenceUrl} target="_blank" rel="noreferrer" className="text-gold hover:underline">frame {i + 1}</a>
                    ))}
                  </div>
                )}
              </div>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}
