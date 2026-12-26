import React, { useEffect, useRef, useState } from "react";
import * as api from "../lib/api";
import { Card, Title, Sub, Button, Badge } from "../components/ui";

type CamState = "idle" | "connecting" | "connected" | "disconnected" | "error" | "demo";

export default function LiveMonitoring() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState<CamState>("idle");
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [result, setResult] = useState<any>(null);
  const [caps, setCaps] = useState<any>(null);
  const [source, setSource] = useState<"webcam" | "upload" | "demo">("webcam");
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => { api.get("/cv/capabilities").then(setCaps).catch(() => {}); }, []);

  const stopStream = () => {
    if (streamRef.current) { streamRef.current.getTracks().forEach((t) => t.stop()); streamRef.current = null; }
    if (videoRef.current) videoRef.current.srcObject = null;
  };

  const startWebcam = async () => {
    setStatus("connecting"); setErrorMsg("");
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("getUserMedia not supported in this browser.");
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      streamRef.current = stream;
      if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play(); }
      setStatus("connected");
    } catch (e: any) {
      setStatus("error");
      setErrorMsg(e?.message || "Camera access denied or unavailable.");
      stopStream();
    }
  };

  const stopCam = () => { stopStream(); setStatus("disconnected"); };

  const onUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; if (!f) return;
    setStatus("connecting"); setErrorMsg("");
    try {
      const url = URL.createObjectURL(f);
      if (videoRef.current) {
        videoRef.current.srcObject = null;
        videoRef.current.src = url;
        await videoRef.current.play();
      }
      setStatus("connected");
      setSource("upload");
    } catch (err: any) {
      setStatus("error"); setErrorMsg(err?.message || "Could not play uploaded file.");
    }
  };

  const startDemo = async () => {
    // Use a small inline canvas animation as demo feed fallback
    setStatus("connecting"); setErrorMsg("");
    try {
      const v = videoRef.current;
      if (!v) throw new Error("Video element not ready.");
      // Generate a demo canvas stream
      const canvas = document.createElement("canvas");
      canvas.width = 640; canvas.height = 480;
      const ctx = canvas.getContext("2d")!;
      let t = 0;
      const draw = () => {
        t += 0.02;
        ctx.fillStyle = "#0a0b0d"; ctx.fillRect(0, 0, 640, 480);
        ctx.strokeStyle = "rgba(255,181,71,0.4)"; ctx.lineWidth = 1;
        for (let i = 0; i < 8; i++) {
          ctx.beginPath();
          ctx.arc(320 + Math.sin(t + i) * 120, 240 + Math.cos(t * 0.7 + i) * 80, 30 + i * 8, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = "#D9B36C"; ctx.font = "16px monospace";
        ctx.fillText("DEMO MODE — simulated feed", 20, 30);
        ctx.fillStyle = "#92979D"; ctx.font = "12px monospace";
        ctx.fillText(new Date().toLocaleTimeString(), 20, 480 - 20);
        requestAnimationFrame(draw);
      };
      draw();
      const stream = (canvas as any).captureStream ? (canvas as any).captureStream(30) : null;
      if (!stream) throw new Error("Canvas captureStream not supported.");
      streamRef.current = stream;
      v.srcObject = stream; await v.play();
      setStatus("demo");
      setSource("demo");
    } catch (err: any) {
      setStatus("error"); setErrorMsg(err?.message || "Demo mode unavailable.");
    }
  };

  const captureAndAnalyze = async () => {
    const v = videoRef.current; if (!v) return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth || 640; c.height = v.videoHeight || 480;
    const ctx = c.getContext("2d"); if (!ctx) return;
    try { ctx.drawImage(v, 0, 0); } catch { setStatus("error"); setErrorMsg("Could not capture frame."); return; }
    const blob = await new Promise<Blob | null>((res) => c.toBlob((b) => res(b), "image/jpeg"));
    if (!blob) return;
    const fd = new FormData(); fd.append("file", blob, "frame.jpg");
    try {
      const r = await fetch("/api/cv/detect", { method: "POST", body: fd });
      setResult(await r.json());
    } catch (e: any) { setStatus("error"); setErrorMsg(e?.message || "Analysis failed."); }
  };

  const analyzeUpload = async (f: File) => {
    const fd = new FormData(); fd.append("file", f);
    const r = await fetch("/api/cv/detect", { method: "POST", body: fd });
    setResult(await r.json());
  };

  const statusColor: Record<CamState, string> = {
    idle: "steel", connecting: "amber", connected: "green", disconnected: "steel", error: "red", demo: "amber",
  };
  const statusLabel: Record<CamState, string> = {
    idle: "IDLE", connecting: "CONNECTING", connected: "CONNECTED", disconnected: "DISCONNECTED", error: "ERROR", demo: "DEMO MODE",
  };

  return (
    <div className="p-6 space-y-4">
      <div><Title>Live Monitoring</Title><Sub>Camera feeds, detection overlays and PPE analysis.</Sub></div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <div className="flex items-center justify-between mb-3">
            <div className="font-display font-semibold">Camera Feed</div>
            <Badge color={statusColor[status] as any}>{statusLabel[status]}</Badge>
          </div>
          <video ref={videoRef} className="w-full rounded bg-black aspect-video" muted playsInline />
          {status === "error" && (
            <div className="mt-3 text-sm text-critical">{errorMsg}</div>
          )}
          <div className="flex flex-wrap gap-2 mt-3">
            {status !== "connected" && status !== "demo" ? (
              <Button onClick={startWebcam}>Start Webcam</Button>
            ) : (
              <Button onClick={stopCam} variant="secondary">Stop</Button>
            )}
            <Button variant="secondary" onClick={captureAndAnalyze} disabled={status !== "connected" && status !== "demo"}>Analyse Frame</Button>
            <label className="px-4 py-2 rounded text-sm border border-amber/40 text-amber cursor-pointer hover:bg-amber/10">
              Upload Image/Video
              <input type="file" accept="image/*,video/*" className="hidden" onChange={onUpload} />
            </label>
            <Button variant="secondary" onClick={startDemo}>Demo Feed</Button>
          </div>
          <div className="text-xs text-steel mt-3">
            Source: {source}. Webcam requires browser permission. Uploaded video plays locally. Demo mode generates a synthetic feed labelled DEMO.
          </div>
        </Card>
        <Card>
          <div className="font-display font-semibold mb-3">Detection Result</div>
          {result ? (
            <div className="space-y-3">
              <div className="text-sm">Persons detected: <span className="text-amber font-bold">{result.count}</span></div>
              {result.annotated_b64 && <img src={`data:image/jpeg;base64,${result.annotated_b64}`} className="w-full rounded" />}
              <div className="text-xs text-steel">Boxes: {JSON.stringify(result.boxes)}</div>
            </div>
          ) : <div className="text-steel text-sm">Run analysis to see results.</div>}
        </Card>
      </div>
      <Card>
        <div className="font-display font-semibold mb-3">Model Capabilities</div>
        {caps && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
            <div><span className="text-steel">Person detection:</span> {caps.person_detection}</div>
            <div><span className="text-steel">PPE detection:</span> {caps.ppe_detection}</div>
            <div><span className="text-steel">Tracking:</span> {caps.tracking}</div>
            <div><span className="text-steel">Calibration:</span> {caps.calibration}</div>
          </div>
        )}
        <p className="text-xs text-steel mt-3">PPE detection requires trained model weights not bundled; labelled as planned integration. Distances are estimates unless camera calibration is configured.</p>
      </Card>
    </div>
  );
}
