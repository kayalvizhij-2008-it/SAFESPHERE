import React, { useEffect, useRef, useState } from "react";
import * as api from "../lib/api";
import { useApp } from "../context/AppContext";
import { Card, Title, Sub, Button, Badge, PageHeader, DemoTag, Spinner } from "../components/ui";

type CamState = "connecting" | "connected" | "disconnected" | "error" | "demo";

const STATE_LABEL: Record<CamState, string> = {
  connecting: "CONNECTING",
  connected: "CONNECTED",
  disconnected: "DISCONNECTED",
  error: "ERROR",
  demo: "DEMO",
};

const STATE_COLOR: Record<CamState, string> = {
  connecting: "amber",
  connected: "green",
  disconnected: "steel",
  error: "red",
  demo: "gold",
};

interface CameraCardProps {
  title: string;
  subtitle: string;
  state: CamState;
  error?: string;
  videoRef?: React.RefObject<HTMLVideoElement | null>;
  onPlaying?: () => void;
  onEnded?: () => void;
  onError?: () => void;
  children?: React.ReactNode;
}

function CameraCard({ title, subtitle, state, error, videoRef, onPlaying, onEnded, onError, children }: CameraCardProps) {
  return (
    <Card>
      <div className="flex items-center justify-between mb-3">
        <div>
          <div className="font-display font-semibold">{title}</div>
          <div className="text-xs text-silver">{subtitle}</div>
        </div>
        <Badge color={STATE_COLOR[state] as any}>{STATE_LABEL[state]}</Badge>
      </div>
      <video
        ref={videoRef}
        className="w-full rounded bg-black aspect-video"
        muted
        playsInline
        controls={false}
        onPlaying={onPlaying}
        onEnded={onEnded}
        onError={onError}
      />
      {state === "error" && error && <div className="mt-3 text-sm text-[#ff8a95]">{error}</div>}
      {state === "disconnected" && error && <div className="mt-3 text-xs text-silver">{error}</div>}
      {children}
    </Card>
  );
}

export default function LiveMonitoring() {
  const { cameras } = useApp();
  const [caps, setCaps] = useState<any>(null);
  const webcamRef = useRef<HTMLVideoElement>(null);
  const uploadRef = useRef<HTMLVideoElement>(null);
  const demoRef = useRef<HTMLVideoElement>(null);

  const [webcamState, setWebcamState] = useState<CamState>("disconnected");
  const [webcamErr, setWebcamErr] = useState("");
  const webcamStream = useRef<MediaStream | null>(null);

  const [uploadState, setUploadState] = useState<CamState>("disconnected");
  const [uploadErr, setUploadErr] = useState("");
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadUrl, setUploadUrl] = useState("");

  const [demoState, setDemoState] = useState<CamState>("disconnected");
  const [demoErr, setDemoErr] = useState("");
  const demoStream = useRef<MediaStream | null>(null);

  const [streamUrl, setStreamUrl] = useState("");
  const [streamState, setStreamState] = useState<CamState>("disconnected");
  const [streamErr, setStreamErr] = useState("");
  const streamRef = useRef<HTMLVideoElement>(null);
  const [cameraOverrides, setCameraOverrides] = useState<Record<string, any>>({});

  const [result, setResult] = useState<any>(null);
  const [resultErr, setResultErr] = useState("");
  const [analyzing, setAnalyzing] = useState(false);

  useEffect(() => { api.get("/cv/capabilities").then(setCaps).catch(() => {}); }, []);

  useEffect(() => {
    const cam = cameras?.[0];
    if (cam && !streamUrl) {
      setStreamUrl(cam.stream_url || "");
      if (cam.state === "error") {
        setStreamState("error");
        setStreamErr(cam.last_error || "Camera could not connect.");
      } else {
        setStreamState("disconnected");
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameras]);

  const stopStream = (ref: React.MutableRefObject<MediaStream | null>) => {
    if (ref.current) { ref.current.getTracks().forEach((t) => t.stop()); ref.current = null; }
  };

  const startWebcam = async () => {
    setWebcamState("connecting"); setWebcamErr("");
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("getUserMedia not supported in this browser.");
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      webcamStream.current = stream;
      if (webcamRef.current) { webcamRef.current.srcObject = stream; await webcamRef.current.play(); }
    } catch (e: any) {
      setWebcamState("error"); setWebcamErr(e?.message || "Camera access denied or unavailable.");
      stopStream(webcamStream);
    }
  };
  const stopWebcam = () => {
    stopStream(webcamStream);
    if (webcamRef.current) webcamRef.current.srcObject = null;
    setWebcamState("disconnected");
  };

  const onUploadFile = async (f: File) => {
    setUploadFile(f);
    setUploadErr("");
    if (uploadUrl) URL.revokeObjectURL(uploadUrl);
    const url = URL.createObjectURL(f);
    setUploadUrl(url);
    if (f.type.startsWith("image/")) {
      setUploadState("disconnected");
      setUploadErr("Image loaded. Use Analyse Uploaded Image.");
      return;
    }
    setUploadState("connecting");
    try {
      if (uploadRef.current) { uploadRef.current.srcObject = null; uploadRef.current.src = url; await uploadRef.current.play(); }
    } catch (e: any) {
      setUploadState("error"); setUploadErr(e?.message || "Could not play uploaded file.");
    }
  };
  const retryUpload = async () => {
    if (!uploadFile || !uploadUrl) return;
    setUploadState("connecting"); setUploadErr("");
    try {
      if (uploadRef.current) { uploadRef.current.src = uploadUrl; await uploadRef.current.play(); }
    } catch (e: any) {
      setUploadState("error"); setUploadErr(e?.message || "Could not play uploaded file.");
    }
  };

  const startDemo = async () => {
    setDemoState("connecting"); setDemoErr("");
    try {
      const v = demoRef.current; if (!v) throw new Error("Video element not ready.");
      const canvas = document.createElement("canvas");
      canvas.width = 640; canvas.height = 480;
      const ctx = canvas.getContext("2d")!;
      let t = 0;
      let raf = 0;
      const draw = () => {
        t += 0.02;
        ctx.fillStyle = "#0a0b0d"; ctx.fillRect(0, 0, 640, 480);
        ctx.strokeStyle = "rgba(216,178,106,0.4)"; ctx.lineWidth = 1;
        for (let i = 0; i < 8; i++) {
          ctx.beginPath();
          ctx.arc(320 + Math.sin(t + i) * 120, 240 + Math.cos(t * 0.7 + i) * 80, 30 + i * 8, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = "#D8B26A"; ctx.font = "16px monospace";
        ctx.fillText("DEMO MODE — simulated feed", 20, 30);
        ctx.fillStyle = "#9CA0A8"; ctx.font = "12px monospace";
        ctx.fillText(new Date().toLocaleTimeString(), 20, 460);
        raf = requestAnimationFrame(draw);
      };
      draw();
      const stream = (canvas as any).captureStream ? (canvas as any).captureStream(30) : null;
      if (!stream) throw new Error("Canvas captureStream not supported.");
      demoStream.current = stream;
      if (demoRef.current) { demoRef.current.srcObject = stream; await demoRef.current.play(); }
      (stream as any).__stopDraw = () => cancelAnimationFrame(raf);
    } catch (e: any) {
      setDemoState("error"); setDemoErr(e?.message || "Demo mode unavailable.");
    }
  };
  const stopDemo = () => {
    const s = demoStream.current as any;
    if (s) {
      if (s.__stopDraw) s.__stopDraw();
      s.getTracks?.().forEach((t: MediaStreamTrack) => t.stop());
      demoStream.current = null;
    }
    if (demoRef.current?.srcObject) demoRef.current.srcObject = null;
    setDemoState("disconnected");
  };

  const applyCamera = (cam: any) => {
    const st = (cam?.state || "disconnected") as CamState;
    setStreamState(st);
    setStreamErr(cam?.last_error || "");
    if (st === "connected" && streamRef.current && (cam.stream_url || streamUrl)) {
      streamRef.current.src = cam.stream_url || streamUrl;
      streamRef.current.play().catch((e: any) => {
        setStreamState("error");
        setStreamErr(e?.message || "The browser could not play this stream.");
      });
    }
  };

  const saveStreamUrl = async () => {
    const cam = cameras?.[0];
    if (!cam) return;
    setStreamState("connecting"); setStreamErr("");
    try {
      const updated = await api.put(`/cameras/${cam.id}/source`, { streamUrl: streamUrl || null });
      applyCamera(updated);
    } catch (e: any) {
      setStreamState("error"); setStreamErr(e?.message || "Could not save stream URL.");
    }
  };

  const retryStream = async () => {
    const cam = cameras?.[0];
    if (!cam) return;
    setStreamState("connecting"); setStreamErr("");
    try {
      const updated = await api.post(`/cameras/${cam.id}/retry`);
      applyCamera(updated);
    } catch (e: any) {
      setStreamState("error"); setStreamErr(e?.message || "Retry failed.");
    }
  };

  const retryCamera = async (cid: string) => {
    try {
      const updated = await api.post(`/cameras/${cid}/retry`);
      setCameraOverrides((prev) => ({ ...prev, [cid]: updated }));
    } catch { /* keep the shown state */ }
  };

  const analyzeFrame = async (v: HTMLVideoElement | null) => {
    if (!v) return;
    setAnalyzing(true); setResultErr("");
    const c = document.createElement("canvas");
    c.width = v.videoWidth || 640; c.height = v.videoHeight || 480;
    const ctx = c.getContext("2d"); if (!ctx) { setAnalyzing(false); return; }
    try { ctx.drawImage(v, 0, 0); } catch { setResultErr("The frame could not be captured."); setAnalyzing(false); return; }
    const blob = await new Promise<Blob | null>((res) => c.toBlob((b) => res(b), "image/jpeg"));
    if (!blob) { setResultErr("The frame could not be encoded."); setAnalyzing(false); return; }
    const fd = new FormData(); fd.append("file", blob, "frame.jpg");
    try {
      setResult(await api.upload("/cv/detect", fd));
    } catch (e: any) {
      setResultErr(e?.message || "Frame analysis failed.");
    }
    setAnalyzing(false);
  };

  const onUploadAnalyze = async (f: File) => {
    const fd = new FormData(); fd.append("file", f);
    setResultErr(""); setAnalyzing(true);
    try {
      setResult(await api.upload("/cv/detect", fd));
    } catch (e: any) {
      setResultErr(e?.message || "File analysis failed.");
    }
    setAnalyzing(false);
  };

  const playingSources = [webcamState, uploadState, demoState, streamState].filter((s) => s === "connected" || s === "demo").length;
  const primaryCamera = cameras?.[0];

  return (
    <div className="p-6 space-y-4 page-rise">
      <PageHeader
        eyebrow="Live Monitoring"
        title="Live Monitoring"
        subtitle="Camera feeds, detection overlays and model capabilities. Connected is shown only when a video is actually playing."
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <CameraCard
          title="Webcam"
          subtitle="Browser camera (getUserMedia)"
          state={webcamState}
          error={webcamErr}
          videoRef={webcamRef}
          onPlaying={() => setWebcamState("connected")}
          onEnded={() => setWebcamState("disconnected")}
          onError={() => { setWebcamState("error"); setWebcamErr("Webcam stream stopped or failed."); }}
        >
          <div className="flex flex-wrap gap-2 mt-3">
            {webcamState !== "connected" ? (
              <Button onClick={startWebcam}>{webcamState === "error" ? "Retry Webcam" : "Start Webcam"}</Button>
            ) : (
              <Button onClick={stopWebcam} variant="secondary">Disconnect</Button>
            )}
            <Button variant="secondary" onClick={() => analyzeFrame(webcamRef.current)} disabled={webcamState !== "connected" || analyzing}>
              {analyzing ? "Analysing…" : "Analyse Frame"}
            </Button>
          </div>
        </CameraCard>

        <CameraCard
          title="Uploaded Video"
          subtitle="Plays locally in the browser"
          state={uploadState}
          error={uploadErr}
          videoRef={uploadRef}
          onPlaying={() => setUploadState("connected")}
          onEnded={() => setUploadState("disconnected")}
          onError={() => { setUploadState("error"); setUploadErr("The uploaded file could not be played."); }}
        >
          <div className="flex flex-wrap gap-2 mt-3">
            <label className="btn btn-ghost text-xs cursor-pointer">
              Upload Image/Video
              <input type="file" accept="image/*,video/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) onUploadFile(f); }} />
            </label>
            {uploadState === "error" && uploadFile && (
              <Button variant="secondary" onClick={retryUpload}>Retry Playback</Button>
            )}
            <Button variant="secondary" onClick={() => analyzeFrame(uploadRef.current)} disabled={uploadState !== "connected" || analyzing}>
              Analyse Frame
            </Button>
            {uploadFile && (
              <Button variant="secondary" onClick={() => onUploadAnalyze(uploadFile)} disabled={analyzing}>
                Analyse Uploaded File
              </Button>
            )}
          </div>
        </CameraCard>

        <CameraCard
          title="Demo Feed"
          subtitle="Synthetic feed labelled DEMO"
          state={demoState}
          error={demoErr}
          videoRef={demoRef}
          onPlaying={() => setDemoState("demo")}
          onEnded={() => setDemoState("disconnected")}
          onError={() => { setDemoState("error"); setDemoErr("Demo feed failed to play."); }}
        >
          <div className="flex flex-wrap gap-2 mt-3">
            {demoState !== "demo" ? (
              <Button onClick={startDemo}>{demoState === "error" ? "Retry Demo Feed" : "Start Demo Feed"}</Button>
            ) : (
              <Button onClick={stopDemo} variant="secondary">Disconnect</Button>
            )}
            <Button variant="secondary" onClick={() => analyzeFrame(demoRef.current)} disabled={demoState !== "demo" || analyzing}>
              Analyse Frame
            </Button>
          </div>
          <div className="text-xs text-silver mt-2">Demo feed is synthetic and labelled DEMO. It is not a real camera.</div>
        </CameraCard>

        <CameraCard
          title="Camera Stream URL"
          subtitle="Direct browser-playable HTTP(S) URL"
          state={streamState}
          error={streamErr}
          videoRef={streamRef}
          onPlaying={() => setStreamState("connected")}
          onEnded={() => { setStreamState("disconnected"); setStreamErr("The stream ended."); }}
          onError={() => { setStreamState("error"); setStreamErr("The browser could not play this stream. Check the URL and retry."); }}
        >
          <div className="flex flex-wrap gap-2 mt-3">
            <input
              value={streamUrl}
              onChange={(e) => setStreamUrl(e.target.value)}
              placeholder="https://…/playlist.m3u8 or .mp4"
              className="flex-1 bg-obsidian border border-white/10 rounded px-3 py-2 text-sm min-w-[200px]"
            />
            <Button onClick={saveStreamUrl}>Save &amp; Play</Button>
            <Button variant="secondary" onClick={retryStream}>Retry</Button>
          </div>
          <div className="text-xs text-silver mt-2">
            RTSP is not playable in a browser. Use a gateway such as MediaMTX to republish as HLS or WebRTC, then paste that URL here.
          </div>
        </CameraCard>
      </div>

      <Card>
        <div className="font-display font-semibold mb-3">Detection Result</div>
        {resultErr && <div className="text-sm text-[#ff8a95] mb-2">{resultErr}</div>}
        {result ? (
          <div className="space-y-3">
            <div className="text-sm">Persons detected: <span className="text-gold font-bold tnum">{result.count}</span></div>
            {result.ppeAvailable != null && (
              <div className="text-sm">
                PPE detections: <span className="text-gold font-bold tnum">{result.ppeDetections?.length ?? 0}</span>
                {result.ppeUncertain > 0 && <span className="text-amber ml-2">Uncertain: {result.ppeUncertain}</span>}
              </div>
            )}
            {result.annotated_b64 && <img src={`data:image/jpeg;base64,${result.annotated_b64}`} className="w-full rounded max-h-96 object-contain" />}
            {result.ppeDetections?.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-silver text-left border-b border-white/10">
                      <th className="py-1">Class</th><th className="py-1">Confidence</th><th className="py-1">Box</th><th className="py-1">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.ppeDetections.map((d: any, i: number) => (
                      <tr key={i} className="border-b border-white/5">
                        <td className="py-1">{d.className}</td>
                        <td className="py-1 tnum">{(d.confidence * 100).toFixed(0)}%</td>
                        <td className="py-1 text-silver">[{d.box?.join(", ")}]</td>
                        <td className="py-1"><Badge color={d.status === "Uncertain" ? "amber" : "steel"}>{d.status}</Badge></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <details className="text-xs text-silver">
              <summary className="cursor-pointer">Person boxes (raw)</summary>
              <pre className="mt-2 bg-obsidian/40 p-2 rounded overflow-auto">{JSON.stringify(result.boxes, null, 2)}</pre>
            </details>
            <div className="text-xs text-silver">{result.note}</div>
          </div>
        ) : (
          <div className="text-silver text-sm">Run analysis on a frame to see results.</div>
        )}
      </Card>

      <Card>
        <div className="font-display font-semibold mb-3">Model Capabilities</div>
        {caps && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
            <div><span className="text-silver">Person detection:</span> {caps.person_detection?.available ? `${caps.person_detection.model} (${caps.person_detection.runtime})` : "unavailable"}</div>
            <div>
              <span className="text-silver">PPE detection:</span>{" "}
              {caps.ppe_detection?.available ? caps.ppe_detection.model : "PPE model unavailable"}
              {caps.ppe_detection?.available && (
                <div className="text-xs text-silver mt-1">
                  Dataset: {caps.ppe_detection.dataset}. Licence: {caps.ppe_detection.license}
                </div>
              )}
            </div>
            <div><span className="text-silver">Tracking:</span> {caps.tracking?.available ? caps.tracking.method : "unavailable"}</div>
            <div><span className="text-silver">Calibration:</span> {caps.calibration?.available ? "available" : "not configured (distances are estimates)"}</div>
          </div>
        )}
        <div className="text-xs text-silver mt-3">
          Browser playback: {caps ? "MP4, WebM, HLS where supported" : "checking…"}. RTSP needs a gateway. {playingSources} feed(s) currently playing.
        </div>
      </Card>

      <Card>
        <div className="font-display font-semibold mb-3">Configured Cameras ({cameras?.length ?? 0})</div>
        <div className="space-y-2">
          {(cameras || []).map((c: any) => {
            const cam = cameraOverrides[c.id] || c;
            const st = (cam.state || "disconnected") as CamState;
            return (
              <div key={c.id} className="p-2 bg-obsidian/40 rounded border border-white/5 text-sm flex justify-between gap-3 items-center">
                <span>{c.name} ({c.id})</span>
                <div className="flex items-center gap-2 flex-wrap justify-end">
                  <span className="text-silver text-xs">{cam.source_kind || "unconfigured"} · {cam.stream_url || "no URL"}</span>
                  <Badge color={STATE_COLOR[st] as any}>{STATE_LABEL[st]}</Badge>
                  {(st === "error" || st === "disconnected") && (
                    <Button size="sm" variant="secondary" onClick={() => retryCamera(c.id)}>Retry</Button>
                  )}
                </div>
              </div>
            );
          })}
          {(cameras || []).length === 0 && <div className="text-silver text-sm">No cameras configured.</div>}
        </div>
        {primaryCamera?.last_error && <div className="text-xs text-[#ff8a95] mt-2">{primaryCamera.last_error}</div>}
      </Card>
    </div>
  );
}
