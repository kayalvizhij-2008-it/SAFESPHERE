import React, { useEffect, useState } from "react";
import * as api from "../lib/api";
import { useApp } from "../context/AppContext";
import { lazy, Suspense } from "react";
const FactoryScene = lazy(() => import("../components/three/FactoryScene"));
import { Card, Title, Sub, Button } from "../components/ui";

const LAYERS = ["Workers", "PPE", "Restricted Zones", "Machine Proximity", "Hazard Density", "Cameras", "Incidents"];

export default function DigitalTwin() {
  const { site, zones: _ } = useApp() as any;
  const [zones, setZones] = useState<any[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [layers, setLayers] = useState<Record<string, boolean>>(Object.fromEntries(LAYERS.map((l) => [l, true])));
  const [view, setView] = useState<"perspective" | "top" | "side">("perspective");
  const [time, setTime] = useState(100);

  useEffect(() => { api.get(`/zones?siteId=${site || "SITE-01"}`).then(setZones).catch(() => {}); }, [site]);

  const sel = zones.find((z) => z.id === selected);

  const cameraPos: any = view === "top" ? [0, 22, 0.01] : view === "side" ? [0, 6, 22] : [12, 10, 12];

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div><Title>3D Digital Twin</Title><Sub>Interactive factory environment connected to live safety data.</Sub></div>
        <div className="flex gap-2">
          {(["perspective", "top", "side"] as const).map((v) => (
            <Button key={v} variant={view === v ? "primary" : "secondary"} onClick={() => setView(v)}>{v}</Button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <div className="lg:col-span-3">
          <Card className="p-0 overflow-hidden h-[520px]">
            <div style={{ height: 520 }}>
              <Suspense fallback={<div className="w-full h-full bg-graphite" />}><FactoryScene zones={zones} onSelect={setSelected} selected={selected} cameraPos={cameraPos} showWorkers={layers["Workers"]} showMachines /></Suspense>
            </div>
          </Card>
          <div className="mt-3 flex items-center gap-3">
            <span className="text-xs text-steel">Event replay</span>
            <input type="range" min={0} max={100} value={time} onChange={(e) => setTime(Number(e.target.value))} className="flex-1" />
            <span className="text-xs text-steel">{time}%</span>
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
                <div><span className="text-steel">ID:</span> {sel.id}</div>
                <div><span className="text-steel">Name:</span> {sel.name}</div>
                <div><span className="text-steel">Kind:</span> {sel.kind}</div>
                <div><span className="text-steel">Status:</span> {sel.status}</div>
                <div><span className="text-steel">Risk Score:</span> {sel.risk_score}</div>
                <div><span className="text-steel">Workers:</span> {sel.workers}</div>
                <div><span className="text-steel">Machines:</span> {sel.machines}</div>
              </div>
            ) : (
              <div className="text-steel text-sm">Click a zone in the 3D view.</div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
