import React, { useEffect, useState, Component } from "react";
import * as api from "../lib/api";
import { useApp } from "../context/AppContext";
import { useAnalysis } from "../context/AnalysisContext";
import { lazy, Suspense } from "react";
const FactoryScene = lazy(() => import("../components/three/FactoryScene"));
import { Card, Title, Sub, Button, PageHeader, DemoTag, Empty } from "../components/ui";

const LAYERS = ["Workers", "Machines", "Restricted Zones", "Heat Floor", "Data Streams", "Ghost Trail"];

class WebGLErrorBoundary extends Component<{ children: React.ReactNode }, { hasError: boolean }> {
  constructor(props: any) { super(props); this.state = { hasError: false }; }
  static getDerivedStateFromError() { return { hasError: true }; }
  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full h-full grid place-items-center text-silver text-sm p-6 text-center">
          <div>
            <div className="font-display font-semibold text-ivory mb-2">3D view unavailable</div>
            <div>WebGL is not available in this browser or context. The 3D digital twin needs WebGL to render.</div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function webglAvailable(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

export default function DigitalTwin() {
  const { site } = useApp();
  const { mode, active } = useAnalysis();
  const [zones, setZones] = useState<any[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [layers, setLayers] = useState<Record<string, boolean>>(Object.fromEntries(LAYERS.map((l) => [l, true])));
  const [view, setView] = useState<"perspective" | "top" | "side">("perspective");
  const [time, setTime] = useState(100);
  const [exploded, setExploded] = useState(false);

  useEffect(() => { api.get(`/zones?siteId=${site || "SITE-01"}`).then(setZones).catch(() => {}); }, [site]);

  const sel = zones.find((z) => z.id === selected);
  const cameraPos: any = view === "top" ? [0, 22, 0.01] : view === "side" ? [0, 6, 22] : [12, 10, 12];
  const riskScore = (mode === "video" && active?.risk?.score) ? active.risk.score : 50;
  const showGhosts = layers["Ghost Trail"] && mode === "video" && active?.status === "completed";

  const webgl = typeof window !== "undefined" ? webglAvailable() : true;

  return (
    <div className="p-6 space-y-4 page-rise">
      <PageHeader
        eyebrow="Digital Twin"
        title="3D Digital Twin"
        subtitle="Interactive factory environment connected to live safety data."
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          {(["perspective", "top", "side"] as const).map((v) => (
            <Button key={v} variant={view === v ? "primary" : "secondary"} onClick={() => setView(v)}>{v}</Button>
          ))}
          <Button variant={exploded ? "primary" : "secondary"} onClick={() => setExploded(!exploded)}>Exploded view</Button>
        </div>
        {mode === "video" && active?.status === "completed" && (
          <div className="text-xs text-gold">Video Analysis Mode · risk heat from clip score {riskScore?.toFixed?.(1)}</div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <div className="lg:col-span-3">
          <Card className="p-0 overflow-hidden h-[520px]">
            {webgl ? (
              <WebGLErrorBoundary>
                <div style={{ height: 520 }}>
                  <Suspense fallback={<div className="w-full h-full bg-graphite" />}>
                    <FactoryScene
                      zones={zones}
                      onSelect={setSelected}
                      selected={selected}
                      cameraPos={cameraPos}
                      showWorkers={layers["Workers"]}
                      showMachines={layers["Machines"]}
                      showHeat={layers["Heat Floor"]}
                      showStreams={layers["Data Streams"]}
                      showGhosts={showGhosts}
                      exploded={exploded}
                      replayProgress={time / 100}
                      riskScore={riskScore}
                      autoRotate={false}
                    />
                  </Suspense>
                </div>
              </WebGLErrorBoundary>
            ) : (
              <div className="w-full h-[520px] grid place-items-center text-silver text-sm">
                WebGL is not available. The 3D digital twin needs WebGL to render.
              </div>
            )}
          </Card>
          <div className="mt-3 flex items-center gap-3">
            <span className="text-xs text-silver">Incident replay</span>
            <input type="range" min={0} max={100} value={time} onChange={(e) => setTime(Number(e.target.value))} className="flex-1" />
            <span className="text-xs text-silver tnum">{time}%</span>
          </div>
        </div>

        <div className="space-y-4">
          <Card>
            <div className="font-display font-semibold mb-3">Visualization Layers</div>
            <div className="space-y-2">
              {LAYERS.map((l) => (
                <label key={l} className="flex items-center gap-2 text-sm cursor-pointer">
                  <input type="checkbox" checked={layers[l]} onChange={(e) => setLayers({ ...layers, [l]: e.target.checked })} />
                  {l}
                </label>
              ))}
            </div>
          </Card>

          <Card>
            <div className="font-display font-semibold mb-3">Zone Details</div>
            {sel ? (
              <div className="space-y-2 text-sm">
                <div><span className="text-silver">ID:</span> {sel.id}</div>
                <div><span className="text-silver">Name:</span> {sel.name}</div>
                <div><span className="text-silver">Kind:</span> {sel.kind}</div>
                <div><span className="text-silver">Status:</span> {sel.status}</div>
                <div><span className="text-silver">Risk Score:</span> {sel.risk_score}</div>
                <div><span className="text-silver">Workers:</span> {sel.workers}</div>
                <div><span className="text-silver">Machines:</span> {sel.machines}</div>
              </div>
            ) : (
              <div className="text-silver text-sm">Click a zone in the 3D view.</div>
            )}
          </Card>

          {mode === "video" && active?.status === "completed" && (
            <Card>
              <div className="font-display font-semibold mb-3">Video-linked evidence</div>
              <div className="text-xs text-silver mb-2">
                No spatial mapping exists for uploaded video. Findings are linked to the clip, not to twin coordinates.
              </div>
              <div className="text-sm">{active.summary?.eventsTotal ?? 0} finding(s) · risk {active.risk?.score?.toFixed?.(1)} ({active.risk?.category}).</div>
              <div className="mt-2 space-y-1 max-h-40 overflow-y-auto scrollbar-thin">
                {(active.events || []).slice(0, 6).map((ev: any) => (
                  <div key={ev.id} className="text-xs text-silver border-l-2 border-gold/40 pl-2 py-0.5">
                    {ev.frameTime?.toFixed?.(1)}s · {ev.title}
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}