import React, { useEffect, useRef, useState } from "react";
import * as api from "../lib/api";
import { useApp } from "../context/AppContext";
import { Card, Title, Sub, Button, Badge, PageHeader, DemoTag, Spinner } from "../components/ui";

type CamState = "idle" | "connecting" | "playing" | "stopped" | "error";

interface CameraCardProps {
  title: string;
  subtitle: string;
  state: CamState;
  error?: string;
  videoRef?: React.RefObject<HTMLVideoElement | null>;
  children?: React.ReactNode;
}

function CameraCard({ title, subtitle, state, error, videoRef, children }: CameraCardProps) {
  const label = state === "idle" ? "IDLE" : state === "connecting" ? "CONNECTING" : state === "playing" ? "PLAYING" : state === "stopped" ? "STOPPED" : "ERROR";
  const color = state === "playing" ? "green" : state === "connecting" ? "amber" : state === "error" ? "red" : "steel";
  return (
    <Card>
      <div className="flex items-center justify-between mb-3">
        <div>
          <div className="font-display font-semibold">{title}</div>
          <div className="text-xs text-silver">{subtitle}</div>
        </div>
        <Badge color={color as any}>{label}</Badge>
      </div>
      <video ref={videoRef} className="w-full rounded bg-black aspect-video" muted playsInline controls={false} />
      {state === "error" && error && <div className="mt-3 text-sm text-[#ff8a95]">{error}</div>}
      {children}
    </Card>
  );
}

export default function LiveMonitoring() {
  const { cameras, site } = useApp();
  const [caps, setCaps] = useState<any>(null);
  const webcamRef = useRef<HTMLVideoElement>(null);
  const uploadRef = useRef<HTMLVideoElement>(null);
  const demoRef = useRef<HTMLVideoElement>(null);

  const [webcamState, setWebcamState] = useState<CamState>("idle");
  const [webcamErr, setWebcamErr] = useState("");
  const webcamStream = useRef<MediaStream | null>(null);

  const [uploadState, setUploadState] = useState<CamState>("idle");
  const [uploadErr, setUploadErr] = useState("");
  const [uploadFile, setUploadFile] = useState<File | null>(null);

  const [demoState, setDemoState] = useState<CamState>("idle");
  const [demoErr, setDemoErr] = useState("");

  const [streamUrl, setStreamUrl] = useState("");
  const [streamState, setStreamState] = useState<CamState>("idle");
  const [streamErr, setStreamErr] = useState("");
  const streamRef = useRef<HTMLVideoElement>(null);

  const [result, setResult] = useState<any>(null);
  const [analyzing, setAnalyzing] = useState(false);

  useEffect(() => { api.get("/cv/capabilities").then(setCaps).catch(() => {}); }, []);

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
      setWebcamState("playing");
    } catch (e: any) {
      setWebcamState("error"); setWebcamErr(e?.message || "Camera access denied or unavailable.");
      stopStream(webcamStream);
    }
  };
  const stopWebcam = () => { stopStream(webcamStream); if (webcamRef.current) webcamRef.current.srcObject = null; setWebcamState("stopped"); };

  const onUploadFile = async (f: File) => {
    setUploadFile(f);
    setUploadState("connecting"); setUploadErr("");
    try {
      const url = URL.createObjectURL(f);
      if (uploadRef.current) { uploadRef.current.srcObject = null; uploadRef.current.src = url; await uploadRef.current.play(); }
      setUploadState("playing");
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
        requestAnimationFrame(draw);
      };
      draw();
      const stream = (canvas as any).captureStream ? (canvas as any).captureStream(30) : null;
      if (!stream) throw new Error("Canvas captureStream not supported.");
      if (demoRef.current) { demoRef.current.srcObject = stream; await demoRef.current.play(); }
      setDemoState("playing");
    } catch (e: any) {
      setDemoState("error"); setDemoErr(e?.message || "Demo mode unavailable.");
    }
  };
  const stopDemo = () => {
    if (demoRef.current?.srcObject) { (demoRef.current.srcObject as MediaStream).getTracks().forEach((t) => t.stop()); demoRef.current.srcObject = null; }
    setDemoState("stopped");
  };

  const saveStreamUrl = async () => {
    const cam = cameras?.[0];
    if (!cam) return;
    try {
      await api.put(`/cameras/${cam.id}/source`, { streamUrl: streamUrl || null });
      setStreamState("connecting"); setStreamErr("");
      if (streamRef.current) {
        streamRef.current.src = streamUrl;
        await streamRef.current.play();
        setStreamState("playing");
      }
    } catch (e: any) {
      setStreamState("error"); setStreamErr(e?.message || "Could not save or play stream URL.");
    }
  };

  const captureAndAnalyze = async (v: HTMLVideoElement | null) => {
    if (!v) return;
    setAnalyzing(true);
    const c = document.createElement("canvas");
    c.width = v.videoWidth || 640; c.height = v.videoHeight || 480;
    const ctx = c.getContext("2d"); if (!ctx) { setAnalyzing(false); return; }
    try { ctx.drawImage(v, 0, 0); } catch { setAnalyzing(false); return; }
    const blob = await new Promise<Blob | null>((res) => c.toBlob((b) => res(b), "image/jpeg"));
    if (!blob) { setAnalyzing(false); return; }
    const fd = new FormData(); fd.append("file", blob, "frame.jpg");
    try {
      const r = await fetch("/api/cv/detect", { method: "POST", body: fd });
      setResult(await r.json());
    } catch { /* ignore */ }
    setAnalyzing(false);
  };

  const onUploadAnalyze = async (f: File) => {
    const fd = new FormData(); fd.append("file", f);
    try {
      const r = await fetch("/api/cv/detect", { method: "POST", body: fd });
      setResult(await r.json());
    } catch { /* ignore */ }
  };

  const playingSources = [webcamState, uploadState, demoState, streamState].filter((s) => s === "playing").length;

  return (
    <div className="p-6 space-y-4 page-rise">
      <PageHeader
        eyebrow="Live Monitoring"
        title="Live Monitoring"
        subtitle="Camera feeds, detection overlays and model capabilities. LIVE is shown only when a video is actually playing."
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <CameraCard title="Webcam" subtitle="Browser camera (getUserMedia)" state={webcamState} error={webcamErr} videoRef={webcamRef}>
          <div className="flex flex-wrap gap-2 mt-3">
            {webcamState !== "playing" ? (
              <Button onClick={startWebcam}>Start Webcam</Button>
            ) : (
              <Button onClick={stopWebcam} variant="secondary">Stop</Button>
            )}
            <Button variant="secondary" onClick={() => captureAndAnalyze(webcamRef.current)} disabled={webcamState !== "playing" || analyzing}>
              {analyzing ? "Analysing…" : "Analyse Frame"}
            </Button>
          </div>
        </CameraCard>

        <CameraCard title="Uploaded Video" subtitle="Plays locally in the browser" state={uploadState} error={uploadErr} videoRef={uploadRef}>
          <div className="flex flex-wrap gap-2 mt-3">
            <label className="btn btn-ghost text-xs cursor-pointer">
              Upload Image/Video
              <input type="file" accept="image/*,video/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) onUploadFile(f); }} />
            </label>
            <Button variant="secondary" onClick={() => uploadFile && captureAndAnalyze(uploadRef.current)} disabled={uploadState !== "playing" || analyzing}>
              Analyse Frame
            </Button>
            {uploadFile && (
              <Button variant="secondary" onClick={() => onUploadAnalyze(uploadFile)}>
                Analyse Uploaded Image
              </Button>
            )}
          </div>
        </CameraCard>

        <CameraCard title="Demo Feed" subtitle="Synthetic feed labelled DEMO" state={demoState} error={demoErr} videoRef={demoRef}>
          <div className="flex flex-wrap gap-2 mt-3">
            {demoState !== "playing" ? (
              <Button onClick={startDemo}>Start Demo Feed</Button>
            ) : (
              <Button onClick={stopDemo} variant="secondary">Stop</Button>
            )}
            <Button variant="secondary" onClick={() => captureAndAnalyze(demoRef.current)} disabled={demoState !== "playing" || analyzing}>
              Analyse Frame
            </Button>
          </div>
          <div className="text-xs text-silver mt-2">Demo feed is synthetic and labelled DEMO. It is not a real camera.</div>
        </CameraCard>

        <CameraCard title="Camera Stream URL" subtitle="Direct browser-playable HTTP(S) URL" state={streamState} error={streamErr} videoRef={streamRef}>
          <div className="flex flex-wrap gap-2 mt-3">
            <input
              value={streamUrl}
              onChange={(e) => setStreamUrl(e.target.value)}
              placeholder="https://…/playlist.m3u8 or .mp4"
              className="flex-1 bg-obsidian border border-white/10 rounded px-3 py-2 text-sm min-w-[200px]"
            />
            <Button onClick={saveStreamUrl}>Save &amp; Play</Button>
          </div>
          <div className="text-xs text-silver mt-2">
            RTSP is not playable in a browser. Use a gateway such as MediaMTX to republish as HLS or WebRTC, then paste that URL here.
          </div>
        </CameraCard>
      </div>

      <Card>
        <div className="font-display font-semibold mb-3">Detection Result</div>
        {result ? (
          <div className="space-y-3">
            <div className="text-sm">Persons detected: <span className="text-gold font-bold tnum">{result.count}</span></div>
            {result.annotated_b64 && <img src={`data:image/jpeg;base64,${result.annotated_b64}`} className="w-full rounded max-h-96 object-contain" />}
            <details className="text-xs text-silver">
              <summary className="cursor-pointer">Boxes (raw)</summary>
              <pre className="mt-2 bg-obsidian/40 p-2 rounded overflow-auto">{JSON.stringify(result.boxes, null, 2)}</pre>
            </details>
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
            <div><span className="text-silver">PPE detection:</span> {caps.ppe_detection?.available ? caps.ppe_detection.model : "PPE model unavailable (planned integration)"}</div>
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
          {(cameras || []).map((c: any) => (
            <div key={c.id} className="p-2 bg-obsidian/40 rounded border border-white/5 text-sm flex justify-between gap-3">
              <span>{c.name} ({c.id})</span>
              <span className="text-silver text-xs">{c.source_kind || "unconfigured"} · {c.stream_url || "no URL"}</span>
            </div>
          ))}
          {(cameras || []).length === 0 && <div className="text-silver text-sm">No cameras configured.</div>}
        </div>
      </Card>
    </div>
  );
}