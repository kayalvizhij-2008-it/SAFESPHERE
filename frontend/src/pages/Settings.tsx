import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import * as api from "../lib/api";
import { useApp } from "../context/AppContext";
import { useAuth, ROLE_LABEL } from "../context/AuthContext";
import { Card, Button, PageHeader, Badge, Spinner, DemoTag } from "../components/ui";
import { Play, Save, ShieldCheck } from "lucide-react";

export default function Settings() {
  const { settings, refresh, demoMode } = useApp();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [demo, setDemo] = useState(true);
  const [threshold, setThreshold] = useState("15");
  const [proximity, setProximity] = useState("1.5");
  const [weights, setWeights] = useState({ severity: 0.35, likelihood: 0.25, exposure: 0.2, persistence: 0.2 });
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [replayMsg, setReplayMsg] = useState("");

  useEffect(() => {
    if (!settings || !Object.keys(settings).length) return;
    setDemo(settings.demo_mode === true || settings.demo_mode === "true");
    setThreshold(String(settings.ppe_persistence_seconds ?? 15));
    setProximity(String(settings.proximity_threshold_m ?? 1.5));
    if (settings.risk_weights && typeof settings.risk_weights === "object") {
      setWeights({
        severity: Number(settings.risk_weights.severity ?? 0.35),
        likelihood: Number(settings.risk_weights.likelihood ?? 0.25),
        exposure: Number(settings.risk_weights.exposure ?? 0.2),
        persistence: Number(settings.risk_weights.persistence ?? 0.2),
      });
    }
  }, [settings]);

  const saveAll = async () => {
    setMsg("");
    setErr("");
    const t = Number(threshold);
    const p = Number(proximity);
    const weightSum = weights.severity + weights.likelihood + weights.exposure + weights.persistence;
    if (!Number.isFinite(t) || t < 1 || t > 120) { setErr("PPE persistence threshold must be between 1 and 120 seconds."); return; }
    if (!Number.isFinite(p) || p < 0.1 || p > 20) { setErr("Proximity threshold must be between 0.1 and 20 metres."); return; }
    if (Math.abs(weightSum - 1) > 0.011) { setErr(`Risk factor weights must add up to 1.00 (current sum ${weightSum.toFixed(2)}).`); return; }
    setBusy("save");
    try {
      await Promise.all([
        api.put("/settings/demo_mode", { value: demo }),
        api.put("/settings/ppe_persistence_seconds", { value: t }),
        api.put("/settings/proximity_threshold_m", { value: p }),
        api.put("/settings/risk_weights", { value: weights }),
      ]);
      await refresh();
      setMsg("Settings saved. Re-run a video analysis to apply a changed PPE persistence threshold.");
    } catch (e: any) {
      setErr(e?.message || "Could not save settings.");
    } finally {
      setBusy("");
    }
  };

  const replay = async () => {
    setReplayMsg("");
    setErr("");
    setBusy("replay");
    try {
      await api.post("/demo/replay");
      setReplayMsg("Demo replay started. A demonstration event, incident and alert stream will appear in the Command Center and Incidents pages.");
      refresh();
    } catch (e: any) {
      setErr(e?.message || "Could not start the demo replay.");
    } finally {
      setBusy("");
    }
  };

  const weightSum = weights.severity + weights.likelihood + weights.exposure + weights.persistence;

  return (
    <div className="p-6 space-y-5 page-rise">
      <PageHeader
        eyebrow="Settings"
        title="Settings"
        subtitle="Safety thresholds, risk weights and demonstration controls. Changes are saved to the database."
        tag={demoMode ? <DemoTag label="Demo mode on" /> : <Badge color="green">Live records</Badge>}
      />

      {msg && <Card className="border-success/30"><div className="text-sm text-success">{msg}</div></Card>}
      {err && <Card className="border-critical/30"><div className="text-sm text-[#ff8a95]">{err}</div></Card>}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Card className="xl:col-span-2">
          <div className="font-display font-semibold mb-1">Safety and analysis thresholds</div>
          <div className="text-[11px] text-silver mb-4">These values drive video analysis and risk scoring on the backend.</div>
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-4 p-3 rounded-[12px] bg-obsidian/40 border border-white/5">
              <div>
                <div className="text-sm font-medium">Demonstration data mode</div>
                <div className="text-[11px] text-silver mt-1 max-w-xl leading-relaxed">
                  While on, facility records are labelled as seeded demonstration data across the app. Turn off after loading real facility records.
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={demo}
                onClick={() => setDemo((v) => !v)}
                className={`relative w-12 h-6 rounded-pill border transition-colors shrink-0 ${demo ? "bg-gold/25 border-gold/50" : "bg-white/5 border-white/15"}`}
                aria-label="Toggle demonstration data mode"
              >
                <span className={`absolute top-0.5 w-4 h-4 rounded-full transition-all ${demo ? "left-6 bg-gold" : "left-0.5 bg-silver"}`} />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="set-threshold" className="text-xs text-silver">PPE persistence threshold (seconds)</label>
                <input id="set-threshold" type="number" min={1} max={120} value={threshold} onChange={(e) => setThreshold(e.target.value)} className="field mt-1" />
                <div className="text-[11px] text-silver/75 mt-1">A PPE violation must last this long before the model raises a finding.</div>
              </div>
              <div>
                <label htmlFor="set-prox" className="text-xs text-silver">Proximity threshold (metres)</label>
                <input id="set-prox" type="number" min={0.1} max={20} step={0.1} value={proximity} onChange={(e) => setProximity(e.target.value)} className="field mt-1" />
                <div className="text-[11px] text-silver/75 mt-1">Used for facility proximity policy. Uploaded-video distances are estimates, not metres.</div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <div className="text-xs text-silver">Risk factor weights</div>
                <div className={`text-[11px] ${Math.abs(weightSum - 1) <= 0.011 ? "text-silver" : "text-amber"}`}>Sum {weightSum.toFixed(2)} / 1.00</div>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-2">
                {(["severity", "likelihood", "exposure", "persistence"] as const).map((k) => (
                  <div key={k}>
                    <label htmlFor={`w-${k}`} className="text-[11px] text-silver capitalize">{k}</label>
                    <input
                      id={`w-${k}`}
                      type="number"
                      min={0}
                      max={1}
                      step={0.05}
                      value={weights[k]}
                      onChange={(e) => setWeights((w) => ({ ...w, [k]: Number(e.target.value) }))}
                      className="field mt-1"
                    />
                  </div>
                ))}
              </div>
              <div className="text-[11px] text-silver/75 mt-1">Risk score = weighted sum of the four 1–5 dimensions × 20, capped at 100.</div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={saveAll} disabled={busy === "save"}>
                {busy === "save" ? <Spinner /> : <Save size={15} />} Save settings
              </Button>
              <Button variant="secondary" onClick={() => { setMsg(""); setErr(""); refresh(); }}>Reload stored values</Button>
            </div>
          </div>
        </Card>

        <div className="space-y-4">
          <Card>
            <div className="flex items-center gap-2 mb-3"><ShieldCheck size={16} className="text-gold" /><div className="font-display font-semibold">Signed-in account</div></div>
            {user ? (
              <div className="space-y-1 text-sm">
                <div className="text-ivory font-medium">{user.name}</div>
                <div className="text-silver text-xs">{user.email}</div>
                <div className="pt-1"><Badge color="gold">{ROLE_LABEL[user.role] || user.role}</Badge></div>
                <div className="text-[11px] text-silver/75 pt-2">Sessions use signed HMAC tokens. Passwords are stored as PBKDF2-SHA256 hashes.</div>
              </div>
            ) : <div className="text-sm text-silver">Not signed in.</div>}
          </Card>

          <Card>
            <div className="font-display font-semibold mb-1">Stored configuration</div>
            <div className="text-[11px] text-silver mb-3">Current values in the database.</div>
            <div className="space-y-1.5 text-xs">
              {Object.keys(settings || {}).sort().map((k) => (
                <div key={k} className="flex justify-between gap-3 border-b border-white/5 pb-1.5">
                  <span className="text-silver font-mono">{k}</span>
                  <span className="text-ivory text-right break-all max-w-[60%]">{typeof settings[k] === "object" ? JSON.stringify(settings[k]) : String(settings[k])}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>

      <Card>
        <div className="font-display font-semibold mb-1">Demonstration replay</div>
        <div className="text-[11px] text-silver mb-3 leading-relaxed max-w-3xl">
          Broadcasts a deterministic demonstration scenario (worker detected → PPE violation → zone highlight → incident → alert) and stores one labelled demonstration event and incident. It is clearly marked as demo data.
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={replay} disabled={busy === "replay"}>{busy === "replay" ? <Spinner /> : <Play size={15} />} Start demo replay</Button>
          <Button variant="secondary" onClick={() => navigate("/app/incidents")}>Open incidents</Button>
        </div>
        {replayMsg && <div className="text-xs text-success mt-3">{replayMsg}</div>}
      </Card>
    </div>
  );
}
