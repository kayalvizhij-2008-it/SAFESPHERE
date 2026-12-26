import React, { useEffect, useState } from "react";
import * as api from "../lib/api";
import { useApp } from "../context/AppContext";
import { useAnalysis } from "../context/AnalysisContext";
import { Card, Title, Sub, Button, PageHeader } from "../components/ui";
import { RadarChart, PolarGrid, PolarAngleAxis, Radar, ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip } from "recharts";

export default function PredictiveRisk() {
  const { risk } = useApp();
  const { mode, active } = useAnalysis();
  const [sim, setSim] = useState<any>(null);
  const [ppeDelta, setPpeDelta] = useState(0);
  const [machDelta, setMachDelta] = useState(0);
  const [zoneDelta, setZoneDelta] = useState(0);
  const [repeat, setRepeat] = useState(false);

  const runSim = async () => {
    const r = await api.post("/risk/simulate", { ppeComplianceDelta: ppeDelta, machineActivityDelta: machDelta, zoneViolationDelta: zoneDelta, repeatViolation: repeat });
    setSim(r);
  };

  const dims = risk ? Object.entries(risk.dimensions).map(([k, v]) => ({ subject: k, value: v as number })) : [];

  return (
    <div className="p-6 space-y-4">
      <PageHeader eyebrow="Predictive Risk" title="Predictive Risk Intelligence" subtitle="Configurable risk scoring with scenario simulation. Results are labelled as simulations, not validated predictions." />
      {mode === "video" && active?.status === "completed" && (
        <Card className="border-gold/20">
          <div className="text-xs text-gold mb-1">Video Analysis Mode</div>
          <div className="text-sm">Clip risk: <span className="font-bold">{active.risk?.score?.toFixed?.(1)}</span> ({active.risk?.category}) · live facility risk: <span className="font-bold">{risk?.overall ?? "—"}</span> ({risk?.category}).</div>
        </Card>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <div className="font-display font-semibold mb-3">Current Risk</div>
          <div className="text-5xl font-display font-bold text-amber">{risk?.overall ?? "—"}<span className="text-lg text-steel">/100</span></div>
          <div className="text-sm text-steel mt-1">{risk?.category} risk</div>
          <ResponsiveContainer width="100%" height={240}>
            <RadarChart data={dims}>
              <PolarGrid stroke="#333" />
              <PolarAngleAxis dataKey="subject" />
              <Radar dataKey="value" stroke="#FFB547" fill="#FFB547" fillOpacity={0.3} />
            </RadarChart>
          </ResponsiveContainer>
          <div className="text-xs text-steel mt-2">{risk?.method}</div>
        </Card>
        <Card>
          <div className="font-display font-semibold mb-3">Risk Factors</div>
          <div className="space-y-2">
            {risk?.factors?.map((f: any) => (
              <div key={f.label} className="flex items-center justify-between p-2 bg-obsidian/40 rounded">
                <div><div className="text-sm">{f.label}</div><div className="text-xs text-steel">{f.note}</div></div>
                <div className="text-amber font-bold">{f.value}</div>
              </div>
            ))}
          </div>
          <div className="mt-4">
            <div className="text-xs text-steel mb-2">Risk breakdown (value × weight × 20):</div>
            <div className="space-y-1">
              {risk?.breakdown?.map((b: any) => (
                <div key={b.factor} className="flex items-center justify-between text-xs p-1 bg-obsidian/30 rounded">
                  <span className="capitalize">{b.factor}</span>
                  <span className="text-steel">{b.value} × {b.weight} = </span>
                  <span className="text-amber font-bold">{b.contribution}</span>
                </div>
              ))}
            </div>
          </div>
        </Card>
      </div>

      <Card>
        <div className="font-display font-semibold mb-3">Scenario Simulator</div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="text-xs text-steel">PPE compliance change (%)</label>
            <input type="number" value={ppeDelta} onChange={(e) => setPpeDelta(Number(e.target.value))} className="w-full mt-1 bg-obsidian border border-white/10 rounded px-2 py-1" />
          </div>
          <div>
            <label className="text-xs text-steel">Machine activity change (%)</label>
            <input type="number" value={machDelta} onChange={(e) => setMachDelta(Number(e.target.value))} className="w-full mt-1 bg-obsidian border border-white/10 rounded px-2 py-1" />
          </div>
          <div>
            <label className="text-xs text-steel">Zone violations change</label>
            <input type="number" value={zoneDelta} onChange={(e) => setZoneDelta(Number(e.target.value))} className="w-full mt-1 bg-obsidian border border-white/10 rounded px-2 py-1" />
          </div>
          <div className="flex items-end">
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} /> Repeat violations</label>
          </div>
        </div>
        <div className="mt-4">
          <Button onClick={runSim}>Run Simulation</Button>
        </div>
        {sim && (
          <div className="mt-4 p-4 bg-obsidian/40 rounded border border-amber/30">
            <div className="text-sm">Base: {sim.base} → Simulated: <span className="text-amber font-bold">{sim.simulated}</span> (Δ {sim.delta})</div>
            <div className="text-xs text-steel mt-1">{sim.note}</div>
          </div>
        )}
        <div className="mt-4">
          <ResponsiveContainer width="100%" height={180}>
            <LineChart data={risk?.trend || []}>
              <XAxis dataKey="ts" hide /><YAxis domain={[0, 100]} />
              <Tooltip contentStyle={{ background: "#202226", border: "1px solid #333" }} />
              <Line type="monotone" dataKey="score" stroke="#FFB547" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}
