import React, { useState } from "react";
import * as api from "../lib/api";
import { useAnalysis } from "../context/AnalysisContext";
import { Card, Button, PageHeader, Badge, Spinner, Empty } from "../components/ui";

const SUGGESTIONS = [
  "Summarise open incidents",
  "Which zone has the highest risk?",
  "Most common PPE violation",
  "Explain machine proximity",
  "Recommend corrective actions",
  "Summarise the video analysis",
];

export default function Copilot() {
  const { mode, active } = useAnalysis();
  const [q, setQ] = useState("");
  const [history, setHistory] = useState<{ q: string; a: string; ev: any[] }[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const videoMode = mode === "video" && active?.status === "completed";

  const ask = async (override?: string) => {
    const question = (override ?? q).trim();
    if (!question || busy) return;
    setBusy(true);
    setErr("");
    try {
      const body: any = { question };
      if (videoMode) body.sessionId = active.id;
      const r = await api.post("/copilot", body);
      setHistory((h) => [{ q: question, a: r.answer, ev: r.evidence || [] }, ...h]);
      setQ("");
    } catch (e: any) {
      setErr(e?.message || "The assistant could not answer. Check the backend connection.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="p-6 space-y-4 page-rise">
      <PageHeader
        eyebrow="AI Copilot"
        title="SafeSphere Copilot"
        subtitle="Rule-based assistant that answers only from stored facility and video analysis records. No external language model is called and no values are invented."
        tag={<Badge color="gold">Records-grounded</Badge>}
      />

      <Card>
        <div className="text-xs font-semibold tracking-[0.16em] uppercase text-gold mb-2">Suggested questions</div>
        <div className="flex flex-wrap gap-2">
          {SUGGESTIONS.map((p) => (
            <button key={p} type="button" className="copilot-prompt" onClick={() => ask(p)} disabled={busy}>{p}</button>
          ))}
        </div>
      </Card>

      {videoMode && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-gold">
          <Badge color="gold">Video Analysis Mode</Badge>
          <span>Context: {active.title} ({active.id}) · answers come from this session’s findings</span>
        </div>
      )}

      {history.length === 0 && (
        <Card className="panel-emerald">
          <div className="text-sm text-ivory">SafeSphere Copilot is ready.</div>
          <div className="text-xs text-silver mt-1 leading-relaxed">
            Choose a suggested question or type your own. Answers cite the stored records they use.
            {videoMode ? " The current video analysis session is used as context." : " Open Video Analysis Mode to ask about a completed clip."}
          </div>
        </Card>
      )}

      {err && <Card className="border-critical/30"><div className="text-sm text-[#ff8a95]">{err}</div></Card>}

      <Card>
        <form onSubmit={(e) => { e.preventDefault(); ask(); }} className="flex gap-2">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={videoMode ? "Ask about this video analysis…" : "e.g. Which zone has the highest risk?"}
            className="field flex-1"
            aria-label="Ask the copilot"
          />
          <Button type="submit" disabled={busy || !q.trim()}>{busy ? <Spinner /> : null} {busy ? "Thinking…" : "Ask"}</Button>
        </form>
      </Card>

      <div className="space-y-3">
        {history.length === 0 && !busy && <Empty>No questions yet. Ask one above to see a records-grounded answer.</Empty>}
        {history.map((h, i) => (
          <Card key={i}>
            <div className="text-sm font-medium text-amber mb-2">Q: {h.q}</div>
            <div className="text-sm leading-relaxed mb-2 whitespace-pre-line">{h.a}</div>
            {h.ev.length > 0 && (
              <div className="text-xs text-silver pt-2 border-t border-white/5">
                <div className="text-[10px] uppercase tracking-wider text-silver/70 mb-1">Evidence from stored records</div>
                <div className="flex flex-wrap gap-2">
                  {h.ev.map((e: any, j: number) => (
                    <span key={j} className="px-2 py-0.5 rounded border border-white/10 bg-obsidian/50">
                      {e.type || "record"}: {e.id || e.count || "—"}
                      {e.timestamp ? ` @ ${Number(e.timestamp).toFixed(1)}s` : ""}
                      {e.time != null && e.timestamp == null ? ` @ ${Number(e.time).toFixed(1)}s` : ""}
                      {e.label ? ` · ${e.label}` : ""}
                    </span>
                  ))}
                </div>
                {h.ev.some((e: any) => e.evidenceUrl) && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {h.ev.filter((e: any) => e.evidenceUrl).map((e: any, j: number) => (
                      <a key={j} href={api.withToken(e.evidenceUrl)} target="_blank" rel="noreferrer" className="text-gold hover:underline">evidence frame {j + 1}</a>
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
