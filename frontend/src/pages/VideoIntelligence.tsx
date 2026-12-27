import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import * as api from "../lib/api";
import { useAnalysis } from "../context/AnalysisContext";
import { useApp } from "../context/AppContext";
import { Card, Title, Sub, Button, Badge, PageHeader, DemoTag, Progress, Spinner, RiskBadge, SeverityBadge, Empty, Kpi } from "../components/ui";
import FlipCard from "../components/FlipCard";

const REVIEW_STATUSES = ["unreviewed", "acknowledged", "dismissed", "escalated"];

export default function VideoIntelligence() {
  const { demoMode } = useApp();
  const {
    sessions, loadingSessions, refreshSessions, active, activeId, selectSession, refreshActive,
    startAnalysis, importUpload, importLibrary, importUrl, deleteSession, reviewEvent,
    compare, toggleCompare, clearCompare,
  } = useAnalysis();

  const [library, setLibrary] = useState<any[]>([]);
  const [caps, setCaps] = useState<any>(null);
  const [dragging, setDragging] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [url, setUrl] = useState("");
  const [urlErr, setUrlErr] = useState("");
  const [err, setErr] = useState("");
  const [reviewNote, setReviewNote] = useState("");
  const [selectedEvent, setSelectedEvent] = useState<any>(null);
  const [videoTime, setVideoTime] = useState(0);
  const [tourRunning, setTourRunning] = useState(false);
  const [detections, setDetections] = useState<any[]>([]);
  const [threshold, setThreshold] = useState<number>(15);
  const [thresholdNote, setThresholdNote] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);

  const runDemoTour = async () => {
    if (!library.length) return;
    setTourRunning(true);
    setErr("");
    try {
      const clip = library[0];
      const session = await importLibrary(clip.id);
      await selectSession(session.id);
      await startAnalysis(session.id);
    } catch (e: any) {
      setErr(e?.message || "Demo tour failed.");
    } finally {
      setTourRunning(false);
    }
  };

  useEffect(() => {
    api.get("/video-analysis/library").then(setLibrary).catch(() => {});
    api.get("/video-analysis/capabilities").then(setCaps).catch(() => {});
    api.get("/settings").then((s) => {
      const v = Number(s?.ppe_persistence_seconds);
      if (Number.isFinite(v) && v > 0) setThreshold(v);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (active?.id && active.status === "completed") {
      api.get(`/video-analysis/sessions/${active.id}/detections`).then(setDetections).catch(() => setDetections([]));
    } else {
      setDetections([]);
    }
  }, [active?.id, active?.status]);

  const saveThreshold = async () => {
    setThresholdNote("");
    const v = Number(threshold);
    if (!Number.isFinite(v) || v < 1) {
      setThresholdNote("Enter at least 1 second.");
      return;
    }
    try {
      await api.put("/settings/ppe_persistence_seconds", { value: v });
      setThreshold(v);
      setThresholdNote("Saved. Re-run analysis to apply the new threshold.");
    } catch (e: any) {
      setThresholdNote(e?.message || "Could not save the threshold.");
    }
  };

  useEffect(() => {
    if (active?.events?.length) {
      if (!selectedEvent) setSelectedEvent(active.events[0]);
    } else {
      setSelectedEvent(null);
    }
  }, [active?.id]);

  const handleFiles = async (files: FileList | null) => {
    if (!files || !files.length) return;
    const f = files[0];
    setErr("");
    setUploadProgress(0);
    try {
      const session = await importUpload(f, (p) => setUploadProgress(p));
      await selectSession(session.id);
    } catch (e: any) {
      setErr(e?.message || "Upload failed.");
    } finally {
      setUploadProgress(null);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault(); setDragging(false);
    handleFiles(e.dataTransfer.files);
  };

  const handleUrlImport = async () => {
    setUrlErr("");
    if (!url.trim()) return;
    try {
      const session = await importUrl(url.trim());
      setUrl("");
      await selectSession(session.id);
    } catch (e: any) {
      setUrlErr(e?.message || "Import failed.");
    }
  };

  const handleLibraryImport = async (clipId: string) => {
    setErr("");
    try {
      const session = await importLibrary(clipId);
      await selectSession(session.id);
    } catch (e: any) {
      setErr(e?.message || "Import failed.");
    }
  };

  const handleReanalyse = async (id: string) => {
    await startAnalysis(id);
    await selectSession(id);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this analysis session?")) return;
    await deleteSession(id);
  };

  const seekTo = (t: number) => {
    if (videoRef.current) {
      videoRef.current.currentTime = t;
      videoRef.current.play().catch(() => {});
    }
    setVideoTime(t);
  };

  const onReview = async (status: string) => {
    if (!active || !selectedEvent) return;
    await reviewEvent(active.id, selectedEvent.id, status, reviewNote || undefined);
    const updated = active.events.find((e: any) => e.id === selectedEvent.id);
    if (updated) setSelectedEvent({ ...updated, reviewStatus: status, reviewNote });
    setReviewNote("");
    await refreshActive();
  };

  const handleDownload = async (format: string) => {
    if (!active) return;
    setErr("");
    try {
      await api.download(
        `/video-analysis/sessions/${active.id}/report?format=${format}`,
        `safesphere_${active.id}_video_analysis.${format}`,
      );
    } catch (e: any) {
      setErr(e?.message || "Report download failed.");
    }
  };

  const completed = active?.status === "completed";
  const running = active?.status === "queued" || active?.status === "processing";

  const compareSessions = sessions.filter((s: any) => compare.includes(s.id));

  return (
    <div className="p-6 space-y-6 page-rise">
      <PageHeader
        eyebrow="Video Intelligence Engine"
        title="Video Intelligence"
        subtitle="Upload, analyse and review recorded footage. Results feed the rest of the platform in Video Analysis Mode."
        tag={demoMode
          ? <DemoTag label="Seeded facility data" title="Facility records come from the seeded demo set. Video analysis runs the real models on the backend." />
          : <Badge color="green">Backend connected</Badge>}
      />

      <Card className="border-gold/25">
        <div className="text-sm font-medium text-gold">Real backend analysis pipeline</div>
        <div className="text-xs text-silver mt-1 leading-relaxed">
          Videos are uploaded to the SafeSphere API and processed on the server: frame sampling (~1 fps, max 45 frames), YOLOX-S person detection, nd_ppe_yolo11s PPE detection when installed, tracking, temporal rules (PPE persistence threshold) and transparent risk scoring. Findings need human review. Demo clips are credited third-party footage.
        </div>
      </Card>

      {/* Capabilities strip */}
      <Card>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <Badge color={caps?.demoMode ? "gold" : caps?.personDetection?.available ? "green" : "red"}>Person detection: {caps?.demoMode ? "sample simulation" : caps?.personDetection?.available ? "available" : "unavailable"}</Badge>
          <Badge color={caps?.demoMode ? "gold" : caps?.ppeDetection?.available ? "green" : "red"}>PPE: {caps?.demoMode ? "sample observation" : caps?.ppeDetection?.available ? caps.ppeDetection.model : "unavailable"}</Badge>
          <Badge color={caps?.tracking?.available ? "green" : "steel"}>Tracking: {caps?.tracking?.available ? caps.tracking.method : "unavailable"}</Badge>
          <Badge color="steel">Calibration: {caps?.calibration?.available ? "available" : "not configured"}</Badge>
          <span className="text-xs text-silver ml-auto">Privacy: faces and plates are not stored; only bounding boxes and counts.</span>
        </div>
      </Card>

      <Card>
        <div className="flex flex-col md:flex-row md:items-center gap-3">
          <div className="flex-1">
            <div className="text-sm font-display font-semibold">PPE persistence threshold: {threshold}s</div>
            <div className="text-xs text-silver mt-1">
              A PPE violation must last this long before it is raised. Clips shorter than this threshold never raise a PPE violation.
              {caps?.ppeDetection?.available && caps.ppeDetection.lowConfidenceThreshold != null && (
                <span> Detections below {Math.round(caps.ppeDetection.lowConfidenceThreshold * 100)}% confidence are marked Uncertain.</span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={1}
              max={120}
              value={threshold}
              onChange={(e) => setThreshold(Number(e.target.value))}
              className="w-24 bg-obsidian border border-white/10 rounded px-3 py-2 text-sm"
            />
            <Button size="sm" variant="secondary" onClick={saveThreshold}>Save threshold</Button>
          </div>
        </div>
        {thresholdNote && <div className="text-xs text-silver mt-2">{thresholdNote}</div>}
        {caps?.ppeDetection?.available && (
          <div className="text-[11px] text-silver/70 mt-2">
            Model: {caps.ppeDetection.model} · Dataset: {caps.ppeDetection.dataset} · Licence: {caps.ppeDetection.license}
          </div>
        )}
      </Card>

      {err && <div className="text-sm text-[#ff8a95]">{err}</div>}

      <Card className="border-gold/30">
        <div className="text-xs text-gold mb-2">Run a guided demo: import a credited clip, start the real analysis and open its results</div>
        <Button onClick={runDemoTour} disabled={tourRunning || !library.length}>{tourRunning ? "Tour running…" : "Run guided demo"}</Button>
      </Card>

      {/* Upload + library + URL */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Upload dropzone */}
        <Card>
          <div className="font-display font-semibold mb-3">Upload Video</div>
          <div
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-glass p-6 text-center transition-colors ${dragging ? "border-gold bg-gold/5" : "border-white/15"}`}
          >
            <div className="text-sm text-silver mb-3">Drag and drop a video here, or choose a file.</div>
            <label className="btn btn-ghost text-xs cursor-pointer">
              Choose file
              <input type="file" accept="video/mp4,video/webm,video/quicktime,video/x-matroska" className="hidden" onChange={(e) => handleFiles(e.target.files)} />
            </label>
            <div className="text-[11px] text-silver/70 mt-3">MP4, WebM, MOV, MKV · 0.5s–15min · up to 200 MB</div>
          </div>
          {uploadProgress !== null && (
            <div className="mt-3">
              <div className="text-xs text-silver mb-1">Uploading… {uploadProgress}%</div>
              <Progress value={uploadProgress} />
            </div>
          )}
        </Card>

        {/* URL import */}
        <Card>
          <div className="font-display font-semibold mb-3">Import from URL</div>
          <div className="flex gap-2">
            <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://example.com/clip.mp4" className="flex-1 bg-obsidian border border-white/10 rounded px-3 py-2 text-sm" />
            <Button onClick={handleUrlImport}>Import</Button>
          </div>
          {urlErr && <div className="text-xs text-[#ff8a95] mt-2">{urlErr}</div>}
          <div className="text-[11px] text-silver mt-3">Only public HTTP(S) URLs. Private hosts are rejected.</div>
        </Card>

        {/* Demo library */}
        <Card>
          <div className="font-display font-semibold mb-3">Demo Library</div>
          <div className="space-y-2 max-h-64 overflow-y-auto scrollbar-thin">
            {library.map((c: any) => (
              <div key={c.id} className="p-2 bg-obsidian/40 rounded border border-white/5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate">{c.label}</div>
                    <div className="text-[11px] text-silver">{c.duration?.toFixed?.(1)}s · {c.width}×{c.height} · {c.license}</div>
                  </div>
                  <Button size="sm" variant="secondary" onClick={() => handleLibraryImport(c.id)}>Analyse</Button>
                </div>
                {c.posterUrl && <img src={c.posterUrl} alt={c.label} className="mt-2 w-full rounded aspect-video object-cover" loading="lazy" />}
              </div>
            ))}
            {library.length === 0 && <div className="text-silver text-sm">No demo clips.</div>}
          </div>
        </Card>
      </div>

      {/* Sessions list */}
      <Card>
        <div className="flex items-center justify-between mb-3">
          <div className="font-display font-semibold">Analysis Sessions</div>
          <div className="flex items-center gap-2">
            {compare.length > 0 && <Button size="sm" variant="secondary" onClick={clearCompare}>Clear compare</Button>}
            <Button size="sm" variant="secondary" onClick={() => refreshSessions()}>Refresh</Button>
          </div>
        </div>
        {loadingSessions ? (
          <div className="flex items-center gap-2 text-silver text-sm"><Spinner /> Loading sessions…</div>
        ) : sessions.length === 0 ? (
          <Empty>No sessions yet. Upload a video or pick a demo clip.</Empty>
        ) : (
          <div className="space-y-2 max-h-72 overflow-y-auto scrollbar-thin">
            {sessions.map((s: any) => (
              <div
                key={s.id}
                onClick={() => selectSession(s.id)}
                className={`p-3 rounded border cursor-pointer flex items-center justify-between gap-3 ${activeId === s.id ? "border-gold/40 bg-gold/5" : "border-white/5 bg-obsidian/40"}`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-medium truncate">{s.title}</span>
                    {s.meta?.isLibraryClip && <DemoTag label="Demo clip" />}
                    <Badge color={s.status === "completed" ? "green" : s.status === "failed" ? "red" : s.status === "processing" || s.status === "queued" ? "amber" : "steel"}>{s.status}</Badge>
                    {s.risk?.category && <RiskBadge category={s.risk.category} score={s.risk.score} />}
                  </div>
                  <div className="text-xs text-silver mt-1">{s.id} · {s.duration?.toFixed?.(1)}s · {s.width}×{s.height} · {s.source}</div>
                  {(s.status === "queued" || s.status === "processing") && (
                    <div className="mt-2"><Progress value={s.progress || 0} /><div className="text-[11px] text-silver mt-1">{s.stageLabel || s.status} ({s.progress || 0}%)</div></div>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                  <input type="checkbox" checked={compare.includes(s.id)} onChange={() => toggleCompare(s.id)} title="Compare" />
                  {s.status !== "completed" && s.status !== "processing" && s.status !== "queued" && (
                    <Button size="sm" variant="secondary" onClick={() => handleReanalyse(s.id)}>Analyse</Button>
                  )}
                  {s.status === "ready" && (
                    <Button size="sm" onClick={() => startAnalysis(s.id).then(() => selectSession(s.id))}>Start</Button>
                  )}
                  <Button size="sm" variant="danger" onClick={() => handleDelete(s.id)}>Delete</Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Active session detail */}
      {active && (
        <div className="space-y-4">
          <Card className="border-gold/20">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <Title>{active.title}</Title>
                  {active.meta?.isLibraryClip && <DemoTag label="Demo clip" />}
                  <Badge color={active.status === "completed" ? "green" : active.status === "failed" ? "red" : "amber"}>{active.status}</Badge>
                  {completed && <RiskBadge category={active.risk?.category} score={active.risk?.score} />}
                </div>
                <Sub>{active.id} · {active.filename} · {active.duration?.toFixed?.(1)}s · {active.width}×{active.height}</Sub>
              </div>
              <div className="flex flex-wrap gap-2">
                {completed && (
                  <>
                    <Button size="sm" variant="secondary" onClick={() => handleDownload("json")}>JSON</Button>
                    <Button size="sm" variant="secondary" onClick={() => handleDownload("csv")}>CSV</Button>
                    <Button size="sm" variant="secondary" onClick={() => handleDownload("pdf")}>PDF</Button>
                  </>
                )}
                {!completed && !running && active.status === "ready" && (
                  <Button size="sm" onClick={() => startAnalysis(active.id).then(() => selectSession(active.id))}>Start Analysis</Button>
                )}
                {running && <Button size="sm" variant="secondary" disabled>Running…</Button>}
              </div>
            </div>
            {running && (
              <div className="mt-4">
                <Progress value={active.progress || 0} />
                <div className="text-xs text-silver mt-1">{active.stageLabel || active.status} · {active.progress || 0}%</div>
              </div>
            )}
            {active.status === "failed" && active.error && (
              <div className="mt-3 text-sm text-[#ff8a95]">{active.error}</div>
            )}
          </Card>

          {completed && (
            <>
              {/* KPI section */}
              {(() => {
                const evs = active.events || [];
                const critical = evs.filter((e: any) => e.severity === "critical").length;
                const moderate = evs.filter((e: any) => e.severity === "high" || e.severity === "medium").length;
                const low = evs.filter((e: any) => e.severity === "low").length;
                const ppeEvents = evs.filter((e: any) => e.kind === "ppe").length;
                const uncertain = (detections || []).filter((d: any) => d.status === "Uncertain").length;
                return (
                  <div className="vi-kpi-grid">
                    <div className="vi-kpi"><div className="k">Total findings</div><div className="v">{evs.length}</div><div className="h">Need human review</div></div>
                    <div className="vi-kpi"><div className="k">PPE findings</div><div className="v" style={{ color: "#f2a93b" }}>{ppeEvents}</div><div className="h">PPE model · persistence rule</div></div>
                    <div className="vi-kpi"><div className="k">Critical hazards</div><div className="v" style={{ color: "#ff8a95" }}>{critical}</div><div className="h">Immediate review</div></div>
                    <div className="vi-kpi"><div className="k">Moderate hazards</div><div className="v" style={{ color: "#f2a93b" }}>{moderate}</div><div className="h">High + medium</div></div>
                    <div className="vi-kpi"><div className="k">Low-risk observations</div><div className="v">{low}</div><div className="h">Routine review</div></div>
                    <div className="vi-kpi"><div className="k">Workers detected</div><div className="v">{active.summary?.workersDetected ?? "—"}</div><div className="h">Unique tracks</div></div>
                    <div className="vi-kpi"><div className="k">Uncertain detections</div><div className="v">{uncertain}</div><div className="h">Below confidence threshold</div></div>
                  </div>
                );
              })()}

              {/* Player + timeline */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <Card className="lg:col-span-2">
                  <div className="font-display font-semibold mb-3">Player</div>
                  <video
                    ref={videoRef}
                    src={api.withToken(active.mediaUrl)}
                    poster={api.withToken(active.posterUrl)}
                    controls
                    className="w-full rounded bg-black aspect-video"
                    onTimeUpdate={(e) => setVideoTime((e.target as HTMLVideoElement).currentTime)}
                  />
                  <div className="mt-3">
                    <div className="text-xs text-silver mb-2">Timeline · {active.summary?.framesSampled ?? 0} sampled frames · {active.summary?.samplingInterval ?? "—"}s interval</div>
                    <Timeline
                      timeline={active.summary?.timeline || []}
                      events={active.events || []}
                      duration={active.duration || 0}
                      currentTime={videoTime}
                      onSeek={seekTo}
                    />
                  </div>
                  <div className="mt-4">
                    <div className="text-xs text-silver mb-2">Interactive timeline events · click to jump to timestamp</div>
                    <div className="vi-timeline-events">
                      {(active.events || []).map((ev: any) => (
                        <button key={ev.id} type="button" className="vi-timeline-event" onClick={() => { setSelectedEvent(ev); seekTo(ev.frameTime || 0); }}>
                          <span className="t">00:{String(Math.floor(ev.frameTime || 0)).padStart(2, "0")}</span>
                          <span className="n">{ev.title}</span>
                          <SeverityBadge severity={ev.severity} />
                        </button>
                      ))}
                      {(active.events || []).length === 0 && <div className="text-xs text-silver">No timeline events in this sample.</div>}
                    </div>
                  </div>
                </Card>

                <Card>
                  <div className="font-display font-semibold mb-3">Summary</div>
                  <div className="grid grid-cols-2 gap-3">
                    <Kpi label="Workers" value={active.summary?.workersDetected ?? "—"} hint="unique tracks" />
                    <Kpi label="Peak in frame" value={active.summary?.peakWorkersInFrame ?? "—"} hint="max per frame" />
                    <Kpi label="Detections" value={active.summary?.personsDetections ?? "—"} hint="person boxes" />
                    <Kpi label="Frames" value={`${active.summary?.framesWithPersons ?? 0}/${active.summary?.framesSampled ?? 0}`} hint="with persons" />
                    <Kpi label="Events" value={active.summary?.eventsTotal ?? 0} hint="findings" />
                    <Kpi label="Confidence" value={active.summary?.meanDetectionConfidence != null ? (active.summary.meanDetectionConfidence * 100).toFixed(0) + "%" : "—"} hint="mean detector" />
                  </div>
                </Card>
              </div>

              {/* Risk + findings */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <Card>
                  <div className="font-display font-semibold mb-3">Risk</div>
                  <div className="text-5xl font-display font-bold text-amber tnum">{active.risk?.score?.toFixed?.(1) ?? "—"}</div>
                  <div className="text-sm text-silver mt-1">{active.risk?.category} risk</div>
                  <div className="mt-3"><RiskBadge category={active.risk?.category} score={active.risk?.score} /></div>
                  <div className="text-xs text-silver mt-3">{active.risk?.method}</div>
                  <div className="text-xs text-silver mt-2">{active.risk?.confidenceVsSeverity}</div>
                  {active.risk?.excludedFactors?.length > 0 && (
                    <div className="text-xs text-silver mt-2">Not measured: {active.risk.excludedFactors.join(", ")}</div>
                  )}
                </Card>

                <Card className="lg:col-span-2">
                  <div className="font-display font-semibold mb-3">Findings ({active.events?.length ?? 0})</div>
                  <div className="space-y-2 max-h-96 overflow-y-auto scrollbar-thin">
                    {(active.events || []).map((ev: any) => (
                      <div
                        key={ev.id}
                        onClick={() => setSelectedEvent(ev)}
                        className={`p-3 rounded border cursor-pointer ${selectedEvent?.id === ev.id ? "border-gold/40 bg-gold/5" : "border-white/5 bg-obsidian/40"}`}
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="text-sm font-medium">{ev.title}</div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <SeverityBadge severity={ev.severity} />
                            <Badge color="steel">{ev.kind}</Badge>
                            {ev.confidenceStatus === "Uncertain" && <Badge color="amber">Uncertain</Badge>}
                          </div>
                        </div>
                        <div className="text-xs text-silver mt-1">
                          {ev.frameTime?.toFixed?.(1)}s · confidence {ev.confidence != null ? `${Math.round(ev.confidence * 100)}%` : "not available"} · risk {ev.riskScore?.toFixed?.(0)} ({ev.riskCategory}) · {ev.reviewStatus}
                        </div>
                      </div>
                    ))}
                    {(active.events || []).length === 0 && <Empty>No findings for this clip.</Empty>}
                  </div>
                </Card>
              </div>

              {/* Evidence panel */}
              {selectedEvent && (
                <Card>
                  <div className="font-display font-semibold mb-3">Evidence · {selectedEvent.title}</div>
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    <div>
                      {selectedEvent.evidenceUrl && (
                        <img src={api.withToken(selectedEvent.evidenceUrl)} alt={`Evidence frame for ${selectedEvent.title}`} className="w-full rounded aspect-video object-cover bg-black" />
                      )}
                      <div className="text-xs text-silver mt-2">
                        Frame {selectedEvent.frameIndex} · {selectedEvent.frameTime?.toFixed?.(2)}s · tracks {selectedEvent.trackingIds?.join(", ") || "—"}
                      </div>
                      <div className="text-xs text-silver mt-1">
                        Class {selectedEvent.className || "—"}
                        {selectedEvent.box ? ` · Box [${selectedEvent.box.join(", ")}]` : ""}
                        {selectedEvent.confidenceStatus === "Uncertain" ? " · Uncertain" : ""}
                      </div>
                      <Button size="sm" variant="secondary" className="mt-2" onClick={() => seekTo(selectedEvent.frameTime || 0)}>
                        Seek to frame
                      </Button>
                    </div>
                    <div className="lg:col-span-2 space-y-3">
                      <div className="vi-action-grid">
                        <div className="vi-action-item"><div className="k">What happened?</div><div className="v">{selectedEvent.title}</div></div>
                        <div className="vi-action-item"><div className="k">Where did it happen?</div><div className="v">Frame {selectedEvent.frameIndex} at {selectedEvent.frameTime?.toFixed?.(1)}s · tracks {selectedEvent.trackingIds?.join(", ") || "demo track"}</div></div>
                        <div className="vi-action-item"><div className="k">Why is it dangerous?</div><div className="v">{selectedEvent.kind === "proximity" ? "A worker near an equipment path can be struck or caught if separation is lost." : selectedEvent.kind === "ppe" ? "Missing protective equipment raises injury risk during normal work tasks." : "Entering or approaching a marked boundary can expose a worker to uncontrolled hazards."}</div></div>
                        <div className="vi-action-item"><div className="k">What action is required?</div><div className="v">{selectedEvent.recommendation}</div></div>
                        <div className="vi-action-item"><div className="k">Priority</div><div className="v">{String(selectedEvent.severity || "medium").toUpperCase()} · risk {selectedEvent.riskScore?.toFixed?.(0)} ({selectedEvent.riskCategory})</div></div>
                        <div className="vi-action-item"><div className="k">Suggested resolution</div><div className="v">{selectedEvent.kind === "proximity" ? "Add a physical walkway barrier and a spotter during peak activity. Verify the change on the next shift." : selectedEvent.kind === "ppe" ? "Pause the task, confirm PPE with the worker, record the correction and hold a short toolbox talk." : "Refresh the boundary marking, restrict access and confirm the control with the area owner."}</div></div>
                      </div>
                      <div className="text-sm">{selectedEvent.explanation}</div>
                      <div className="text-xs text-silver">{selectedEvent.method}</div>
                      <div className="text-xs text-silver">{selectedEvent.recommendation}</div>
                      {selectedEvent.factors?.length > 0 && (
                        <div className="space-y-1">
                          <div className="text-[10px] uppercase tracking-wider text-silver/70">Factors</div>
                          {selectedEvent.factors.map((f: any, i: number) => (
                            <div key={i} className="flex items-center justify-between text-xs bg-obsidian/40 rounded px-2 py-1">
                              <span>{f.label}</span><span className="text-gold tnum">{f.value}</span>
                            </div>
                          ))}
                        </div>
                      )}
                      <div className="text-xs text-silver">
                        Confidence (detector) ≠ severity. Confidence {selectedEvent.confidence != null ? `${Math.round(selectedEvent.confidence * 100)}%` : "Uncertain"} · severity {selectedEvent.severity} · risk {selectedEvent.riskScore?.toFixed?.(0)}.
                      </div>
                      <div className="flex flex-wrap gap-2 items-center">
                        <select
                          value={selectedEvent.reviewStatus || "unreviewed"}
                          onChange={(e) => onReview(e.target.value)}
                          className="bg-obsidian border border-white/10 rounded px-2 py-1 text-sm"
                        >
                          {REVIEW_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                        <input
                          value={reviewNote}
                          onChange={(e) => setReviewNote(e.target.value)}
                          placeholder="Review note…"
                          className="flex-1 bg-obsidian border border-white/10 rounded px-3 py-1 text-sm"
                        />
                        <Button size="sm" variant="secondary" onClick={() => onReview(selectedEvent.reviewStatus || "unreviewed")}>Save note</Button>
                      </div>
                      {selectedEvent.reviewNote && (
                        <div className="text-xs text-silver">Note: {selectedEvent.reviewNote}</div>
                      )}
                    </div>
                  </div>
                </Card>
              )}

              {/* Structured detections */}
              {detections.length > 0 && (
                <Card>
                  <div className="font-display font-semibold mb-3">Detections ({detections.length})</div>
                  <div className="overflow-x-auto max-h-80 overflow-y-auto scrollbar-thin">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="text-silver text-left border-b border-white/10">
                          <th className="py-1">Time</th><th className="py-1">Class</th><th className="py-1">Confidence</th>
                          <th className="py-1">Status</th><th className="py-1">Box</th><th className="py-1">Track</th><th className="py-1">Evidence</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detections.map((d: any) => (
                          <tr key={d.id} className="border-b border-white/5">
                            <td className="py-1 tnum">{d.timestamp?.toFixed?.(2)}s</td>
                            <td className="py-1">{d.className}</td>
                            <td className="py-1 tnum">{d.confidence != null ? `${Math.round(d.confidence * 100)}%` : "—"}</td>
                            <td className="py-1"><Badge color={d.status === "Uncertain" ? "amber" : "steel"}>{d.status}</Badge></td>
                            <td className="py-1 text-silver">[{d.box?.join(", ")}]</td>
                            <td className="py-1 text-silver">{d.trackId || "—"}</td>
                            <td className="py-1">{d.evidenceUrl ? <a href={api.withToken(d.evidenceUrl)} target="_blank" rel="noreferrer" className="text-gold hover:underline">frame</a> : "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Card>
              )}

              {/* Tracks */}
              {active.summary?.tracks?.length > 0 && (
                <Card>
                  <div className="font-display font-semibold mb-3">Worker Tracks ({active.summary.tracks.length})</div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                    {active.summary.tracks.map((t: any) => (
                      <div key={t.id} className="p-2 bg-obsidian/40 rounded border border-white/5 text-xs">
                        <div className="font-medium text-ivory">{t.id}</div>
                        <div className="text-silver">{t.firstSeen?.toFixed?.(1)}s → {t.lastSeen?.toFixed?.(1)}s · {t.samples} samples · conf {(t.meanConfidence * 100).toFixed(0)}%</div>
                      </div>
                    ))}
                  </div>
                </Card>
              )}

              {/* Limitations */}
              {active.summary?.limitations?.length > 0 && (
                <Card>
                  <div className="font-display font-semibold mb-3">Limitations</div>
                  <ul className="text-xs text-silver list-disc pl-5 space-y-1">
                    {active.summary.limitations.map((l: string, i: number) => <li key={i}>{l}</li>)}
                  </ul>
                </Card>
              )}

              {/* Privacy */}
              {active.summary?.privacy && (
                <div className="text-xs text-silver/70">{active.summary.privacy}</div>
              )}
            </>
          )}
        </div>
      )}

      {/* Compare table */}
      {compareSessions.length === 2 && (
        <Card>
          <div className="font-display font-semibold mb-3">Comparison</div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-silver text-xs">
                  <th className="text-left py-2">Metric</th>
                  {compareSessions.map((s: any) => <th key={s.id} className="text-left py-2">{s.title}</th>)}
                </tr>
              </thead>
              <tbody>
                <tr className="border-t border-white/5"><td className="py-2 text-silver">Risk score</td>{compareSessions.map((s: any) => <td key={s.id} className="py-2">{s.risk?.score?.toFixed?.(1)} ({s.risk?.category})</td>)}</tr>
                <tr className="border-t border-white/5"><td className="py-2 text-silver">Events</td>{compareSessions.map((s: any) => <td key={s.id} className="py-2">{s.summary?.eventsTotal ?? 0}</td>)}</tr>
                <tr className="border-t border-white/5"><td className="py-2 text-silver">Workers</td>{compareSessions.map((s: any) => <td key={s.id} className="py-2">{s.summary?.workersDetected ?? 0}</td>)}</tr>
                <tr className="border-t border-white/5"><td className="py-2 text-silver">Duration</td>{compareSessions.map((s: any) => <td key={s.id} className="py-2">{s.duration?.toFixed?.(1)}s</td>)}</tr>
                <tr className="border-t border-white/5"><td className="py-2 text-silver">Peak in frame</td>{compareSessions.map((s: any) => <td key={s.id} className="py-2">{s.summary?.peakWorkersInFrame ?? "—"}</td>)}</tr>
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Library credits */}
      {library.length > 0 && (
        <Card>
          <div className="font-display font-semibold mb-3">Demo clip credits</div>
          <div className="space-y-1 text-xs text-silver">
            {library.map((c: any) => (
              <div key={c.id}>
                <span className="text-ivory">{c.label}</span> — {c.license} · {c.author} · {c.source_page && <a href={c.source_page} target="_blank" rel="noreferrer" className="text-gold hover:underline">source</a>}
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

function Timeline({ timeline, events, duration, currentTime, onSeek }: { timeline: any[]; events: any[]; duration: number; currentTime: number; onSeek: (t: number) => void }) {
  const maxPersons = Math.max(1, ...timeline.map((t: any) => t.persons || 0));
  return (
    <div className="relative h-20 bg-obsidian/40 rounded border border-white/5 overflow-hidden">
      {/* sample bars */}
      <div className="absolute inset-0 flex items-end">
        {timeline.map((s: any, i: number) => {
          const left = duration ? (s.time / duration) * 100 : 0;
          const width = duration ? Math.max(0.5, (1 / Math.max(1, timeline.length)) * 100) : 0;
          const h = ((s.persons || 0) / maxPersons) * 100;
          return (
            <div
              key={i}
              className="absolute bottom-0 bg-gold/40 hover:bg-gold/70 cursor-pointer"
              style={{ left: `${left}%`, width: `${width}%`, height: `${h}%`, minWidth: 2 }}
              title={`${s.time?.toFixed?.(1)}s · ${s.persons} person(s)`}
              onClick={() => onSeek(s.time)}
            />
          );
        })}
      </div>
      {/* event markers */}
      {events.map((ev: any) => {
        const left = duration ? ((ev.frameTime || 0) / duration) * 100 : 0;
        const color = ev.severity === "critical" ? "bg-critical" : ev.severity === "high" ? "bg-orange" : ev.severity === "medium" ? "bg-amber" : "bg-gold";
        return (
          <button
            key={ev.id}
            type="button"
            className={`absolute top-0 w-1.5 h-full ${color} opacity-80 hover:opacity-100`}
            style={{ left: `${left}%` }}
            title={`${ev.title} @ ${ev.frameTime?.toFixed?.(1)}s`}
            onClick={() => onSeek(ev.frameTime || 0)}
          />
        );
      })}
      {/* playhead */}
      <div className="absolute top-0 bottom-0 w-0.5 bg-ivory pointer-events-none" style={{ left: `${duration ? (currentTime / duration) * 100 : 0}%` }} />
    </div>
  );
}
