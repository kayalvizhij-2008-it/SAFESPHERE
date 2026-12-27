import React, { useEffect, useState } from "react";
import * as api from "../lib/api";
import { Card, PageHeader, Badge, Kpi, Button, Spinner } from "../components/ui";

function StatusRow({ label, ok, text }: { label: string; ok: boolean; text: string }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2 border-b border-white/5 last:border-0">
      <span className="text-xs text-silver">{label}</span>
      <span className="text-xs text-right flex items-center gap-2"><span className={`w-1.5 h-1.5 rounded-full ${ok ? "bg-success" : "bg-amber"}`} />{text}</span>
    </div>
  );
}

export default function Metrics() {
  const [caps, setCaps] = useState<any>(null);
  const [vidCaps, setVidCaps] = useState<any>(null);
  const [sessions, setSessions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  const load = () => {
    setLoading(true);
    setErr("");
    Promise.all([
      api.get("/cv/capabilities"),
      api.get("/video-analysis/capabilities"),
      api.get("/video-analysis/sessions"),
    ])
      .then(([c, v, s]) => { setCaps(c); setVidCaps(v); setSessions(Array.isArray(s) ? s : []); })
      .catch((e: any) => setErr(e?.message || "Could not load model status."))
      .finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, []);

  const completed = sessions.filter((s: any) => s.status === "completed");
  const framesSampled = completed.reduce((n: number, s: any) => n + (s.summary?.framesSampled || 0), 0);
  const findingsTotal = completed.reduce((n: number, s: any) => n + (s.events?.length ?? 0), 0);
  const confidences = completed.map((s: any) => s.summary?.meanDetectionConfidence).filter((v: any) => typeof v === "number");
  const meanConf = confidences.length ? confidences.reduce((a: number, b: number) => a + b, 0) / confidences.length : null;
  const person = caps?.person_detection;
  const ppe = caps?.ppe_detection;

  return (
    <div className="p-6 space-y-5 page-rise">
      <PageHeader
        eyebrow="Model Metrics"
        title="Model Metrics"
        subtitle="Model status and measured analysis output. Accuracy figures are reported only when a labelled test set exists."
        actions={<Button size="sm" variant="secondary" onClick={load} disabled={loading}>{loading ? <Spinner /> : null} Refresh</Button>}
      />

      {err && <Card className="border-critical/30"><div className="text-sm text-[#ff8a95]">{err}</div><div className="mt-2"><Button size="sm" variant="secondary" onClick={load}>Retry</Button></div></Card>}

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <Kpi label="Completed sessions" value={loading ? "…" : completed.length} hint="Stored video analysis runs" />
        <Kpi label="Frames sampled" value={loading ? "…" : framesSampled} hint="About 1 frame per second, max 45" />
        <Kpi label="Findings generated" value={loading ? "…" : findingsTotal} hint="Requires human review" />
        <Kpi label="Mean detector confidence" value={loading ? "…" : meanConf != null ? `${Math.round(meanConf * 100)}%` : "—"} hint="Mean over completed sessions" accent="green" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <div className="flex items-center justify-between mb-3">
            <div>
              <div className="font-display font-semibold">Person detection · YOLOX-S</div>
              <div className="text-[11px] text-silver mt-0.5">ONNX Runtime on CPU · COCO person class only</div>
            </div>
            <Badge color={person?.available ? "green" : "amber"}>{person?.available ? "Available" : "Unavailable"}</Badge>
          </div>
          {loading ? <div className="h-32 animate-pulse bg-white/[0.03] rounded" /> : (
            <div>
              <StatusRow label="Model file" ok={!!person?.available} text={person?.available ? "Loaded" : person?.error || "Missing"} />
              <StatusRow label="Runtime" ok={!!person?.available} text={person?.runtime || "—"} />
              <StatusRow label="Confidence threshold" ok text={person?.confidenceThreshold != null ? String(person.confidenceThreshold) : "—"} />
              <StatusRow label="Licence" ok text={person?.license || "—"} />
              <div className="mt-4 p-3 rounded-[10px] bg-obsidian/40 border border-white/5">
                <div className="text-xs text-silver mb-2">Detection quality (hand-labelled test set)</div>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div><div className="text-silver">Precision</div><div className="text-ivory font-bold mt-0.5">Not measured</div></div>
                  <div><div className="text-silver">Recall</div><div className="text-ivory font-bold mt-0.5">Not measured</div></div>
                  <div><div className="text-silver">Labelled images</div><div className="text-ivory font-bold mt-0.5">0</div></div>
                </div>
                <div className="text-[11px] text-silver/75 mt-2 leading-relaxed">Precision and recall need a hand-labelled test set, matching boxes at IoU 0.5 and a reported sample size. No test set is labelled yet, so no figures are claimed.</div>
              </div>
            </div>
          )}
        </Card>

        <Card>
          <div className="flex items-center justify-between mb-3">
            <div>
              <div className="font-display font-semibold">PPE detection · nd_ppe_yolo11s</div>
              <div className="text-[11px] text-silver mt-0.5">Helmet and safety-vest classes</div>
            </div>
            <Badge color={ppe?.available ? "green" : "amber"}>{ppe?.available ? "Available" : "Unavailable"}</Badge>
          </div>
          {loading ? <div className="h-32 animate-pulse bg-white/[0.03] rounded" /> : (
            <div>
              <StatusRow label="Model file" ok={!!ppe?.available} text={ppe?.available ? "Loaded" : ppe?.reason || ppe?.error || "Missing"} />
              <StatusRow label="Runtime" ok={!!ppe?.available} text={ppe?.runtime || "—"} />
              <StatusRow label="Uncertain below" ok text={ppe?.lowConfidenceThreshold != null ? `${Math.round(ppe.lowConfidenceThreshold * 100)}% confidence` : "—"} />
              <StatusRow label="Training datasets" ok text={ppe?.dataset || "—"} />
              <StatusRow label="Licence" ok text={ppe?.license || "—"} />
              <div className="mt-4 p-3 rounded-[10px] bg-obsidian/40 border border-white/5">
                <div className="text-xs text-silver mb-2">Detection quality on SafeSphere data</div>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div><div className="text-silver">Precision</div><div className="text-ivory font-bold mt-0.5">Not measured</div></div>
                  <div><div className="text-silver">Recall</div><div className="text-ivory font-bold mt-0.5">Not measured</div></div>
                  <div><div className="text-silver">Labelled images</div><div className="text-ivory font-bold mt-0.5">0</div></div>
                </div>
                <div className="text-[11px] text-silver/75 mt-2 leading-relaxed">The model card reports its own training benchmark. That is the model author's number, not a measurement on SafeSphere footage. Check dataset licences before redistribution.</div>
              </div>
            </div>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <div className="font-display font-semibold mb-1">Video pipeline capabilities</div>
          <div className="text-[11px] text-silver mb-3">Reported live from the backend</div>
          {loading || !vidCaps ? <div className="text-sm text-silver">Loading…</div> : (
            <div>
              <StatusRow label="Person detection" ok={!!vidCaps.personDetection?.available} text={vidCaps.personDetection?.available ? vidCaps.personDetection.model : "Unavailable"} />
              <StatusRow label="PPE detection" ok={!!vidCaps.ppeDetection?.available} text={vidCaps.ppeDetection?.available ? vidCaps.ppeDetection.model : "Unavailable"} />
              <StatusRow label="Tracking" ok={!!vidCaps.tracking?.available} text={vidCaps.tracking?.method || "Unavailable"} />
              <StatusRow label="Calibration" ok={!!vidCaps.calibration?.available} text={vidCaps.calibration?.available ? "Configured" : "Not configured · distances are estimates"} />
              <StatusRow label="Zone mapping for uploaded video" ok={false} text="Not available" />
            </div>
          )}
        </Card>

        <Card>
          <div className="font-display font-semibold mb-1">How to measure accuracy properly</div>
          <ol className="text-xs text-silver leading-relaxed list-decimal pl-5 space-y-1.5 mt-2">
            <li>Collect frames from the target cameras and label people, helmets, vests and violations by hand.</li>
            <li>Match model boxes to labels at IoU 0.5 with a fixed confidence threshold.</li>
            <li>Report precision = TP / (TP + FP), recall = TP / (TP + FN) and the labelled sample size.</li>
            <li>Report results per camera and per lighting condition. Re-measure after any model or threshold change.</li>
            <li>Record the test-set version and date with each reported figure.</li>
          </ol>
          <div className="text-[11px] text-silver/70 mt-3">Until this is done, no accuracy percentage, validation score or model comparison is shown.</div>
        </Card>
      </div>
    </div>
  );
}
