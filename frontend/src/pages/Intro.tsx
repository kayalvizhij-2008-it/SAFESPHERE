import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight, ShieldCheck, Activity, Clapperboard, Video, Users, AlertTriangle, Cpu,
  Eye, Zap, CheckCircle2, Target, TrendingUp, Bell, Radio, Layers, Play,
} from "lucide-react";
import { gsap } from "gsap";
import { AreaChart, Area, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import * as api from "../lib/api";
import { useApp } from "../context/AppContext";
import { useAnalysis } from "../context/AnalysisContext";

const OVERVIEW = [
  { key: "video", label: "Video Intelligence", icon: Clapperboard, title: "Turn recorded footage into reviewed safety findings", desc: "Upload a clip or use a credited demo clip. The backend samples frames, runs person and PPE ONNX models, tracks workers and scores risk. Review an interactive timeline with evidence frames and corrective action.", image: "/media/factory-floor-surveillance.jpg", points: ["Real ONNX inference", "Interactive timeline", "Evidence snapshots", "PDF / CSV reports"] },
  { key: "ppe", label: "PPE Intelligence", icon: ShieldCheck, title: "Helmet and vest compliance", desc: "Zone-level compliance views, missing-PPE distribution and a violation register. Seeded facility records are clearly labelled demonstration data.", image: "/images/industrial/workers-ppe.jpg", points: ["Helmet + vest tracking", "Zone comparison", "Violation register", "Model confidence states"] },
  { key: "risk", label: "Predictive Risk", icon: TrendingUp, title: "Explainable risk score with scenario modelling", desc: "Adjust worker density, proximity, PPE, environment, shift length and hazard exposure. See the score move instantly with preventive actions.", image: "/images/industrial/smt-line.jpg", points: ["Baseline vs predicted risk", "Contributing factors", "Scenario probability", "Preventive recommendations"] },
  { key: "twin", label: "Digital Twin", icon: Layers, title: "A live factory model for zone-level decisions", desc: "Explore a 3D factory floor with machines, workers, restricted zones, hazard hotspots and emergency exits. Click zones to inspect details.", image: "/images/industrial/robotics.jpg", points: ["Interactive 3D plant", "Zone risk heat", "Emergency exits", "Replay timeline"] },
];

const MODULES = [
  { n: "01", title: "PPE Detection", desc: "Helmet and vest detections with confidence values, uncertain states and zone compliance tables.", status: "ONNX model · helmet & vest", image: "/images/industrial/workers-ppe.jpg", icon: ShieldCheck, to: "/app/ppe", demo: false },
  { n: "02", title: "Worker Safety Monitoring", desc: "Privacy-preserving worker records keyed by tracking ID, with PPE status and event frequency across the plant.", status: "Worker records · seeded demo", image: "/images/industrial/factory-floor.jpg", icon: Users, to: "/app/workforce", demo: true },
  { n: "03", title: "Hazard Recognition", desc: "Restricted-zone entries and machine proximity warnings in one register.", status: "Zone + proximity · seeded demo", image: "/images/industrial/factory-4s.jpg", icon: AlertTriangle, to: "/app/zones", demo: true },
  { n: "04", title: "Predictive Risk Intelligence", desc: "Transparent weighted risk scoring with scenario simulation, factor breakdown and priority actions.", status: "Weighted risk model · configurable", image: "/images/industrial/smt-line.jpg", icon: TrendingUp, to: "/app/risk", demo: false },
  { n: "05", title: "Video Intelligence", desc: "Upload a video or use a credited clip. The server runs real detection models and stores findings, evidence and reports.", status: "Real ONNX analysis pipeline", image: "/media/factory-floor-surveillance.jpg", icon: Clapperboard, to: "/video-intelligence", demo: false },
  { n: "06", title: "Incident Prevention", desc: "Investigation workflow from detected to closed, with corrective actions and a full audit history.", status: "Workflow + audit trail", image: "/images/industrial/hero-plant.jpg", icon: CheckCircle2, to: "/app/incidents", demo: false },
];

const FLOW = [
  { title: "OBSERVE", desc: "Cameras and clips feed the safety picture.", icon: Eye },
  { title: "DETECT", desc: "PPE and worker observations are flagged.", icon: Target },
  { title: "ANALYSE", desc: "Context, confidence and history are scored.", icon: Activity },
  { title: "PREDICT", desc: "Scenario models show where risk may rise.", icon: TrendingUp },
  { title: "ALERT", desc: "High-priority findings reach the right owner.", icon: Bell },
  { title: "PREVENT", desc: "Corrective actions close the loop.", icon: ShieldCheck },
];

const HERO_BOXES = [
  { left: "12%", top: "34%", width: "9%", height: "11%", label: "Worker track · demo", warn: false },
  { left: "17%", top: "59%", width: "8%", height: "13%", label: "PPE check · demo", warn: true },
  { left: "66%", top: "43%", width: "7%", height: "10%", label: "Zone presence", warn: false },
];

export default function Intro() {
  const { kpis, risk } = useApp();
  const { sessions } = useAnalysis();
  const [alerts, setAlerts] = useState<any[]>([]);
  const [zones, setZones] = useState<any[]>([]);
  const [tab, setTab] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
    api.get("/alerts").then(setAlerts).catch(() => {});
    api.get("/zones").then(setZones).catch(() => {});
  }, []);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(".lp-anim", { y: 22, opacity: 0 }, { y: 0, opacity: 1, duration: 0.75, stagger: 0.08, ease: "power3.out" });
      gsap.fromTo(".lp-visual", { y: 26, opacity: 0, scale: 0.98 }, { y: 0, opacity: 1, scale: 1, duration: 0.9, delay: 0.15, ease: "power3.out" });
    }, rootRef);
    return () => ctx.revert();
  }, []);

  const active = OVERVIEW[tab];
  const completedSessions = sessions.filter((s: any) => s.status === "completed").length;
  const trend = risk?.trend || [];
  const topZones = [...zones].sort((a, b) => b.risk_score - a.risk_score).slice(0, 4);

  return (
    <div className="lp-root" ref={rootRef}>
      {/* NAV */}
      <header className="lp-nav">
        <div className="lp-container lp-nav-inner">
          <Link to="/" className="lp-brand">
            <span className="lp-brand-mark">
              <svg viewBox="0 0 24 24" width="19" height="19" fill="none" aria-hidden="true">
                <path d="M12 2.6 19.5 5.5v6c0 4.8-3 8.6-7.5 10.5C7.5 20.1 4.5 16.3 4.5 11.5v-6L12 2.6Z" stroke="#6ce7ba" strokeWidth="1.7" fill="rgba(52,211,153,0.12)" />
                <path d="M13 6.6 8.3 12.8h3.2l-.7 4.6 4.9-6.8h-3.2l.5-4Z" fill="#E9D3A3" />
              </svg>
            </span>
            <span>
              <span className="lp-brand-name">SAFESPHERE <span style={{ color: "#d9b878" }}>AI</span></span>
              <span className="lp-brand-sub">Industrial Safety Intelligence</span>
            </span>
          </Link>
          <nav className="lp-nav-links" aria-label="Homepage sections">
            <a href="#overview">Safety overview</a>
            <a href="#platform">Platform</a>
            <a href="#intelligence">Command view</a>
            <a href="#workflow">Workflow</a>
          </nav>
          <div className="lp-nav-actions">
            <Link to="/video-intelligence" className="lp-btn lp-btn-ghost"><Play size={13} /> Video Intelligence</Link>
            <Link to="/app/command" className="lp-btn lp-btn-primary">Open Command Center <ArrowRight size={14} /></Link>
          </div>
        </div>
      </header>

      {/* HERO */}
      <section className="lp-hero">
        <div className="lp-hero-bg" />
        <div className="lp-hero-shade" />
        <div className="lp-container">
          <div className="lp-hero-inner">
            <div className="lp-hero-copy">
              <div className="lp-badge-row lp-anim">
                <span className="lp-chip"><span style={{ width: 6, height: 6, borderRadius: 99, background: "#34d399", display: "inline-block" }} /> Enterprise Safety Platform</span>
                <span className="lp-chip gold">Full-stack live build</span>
              </div>
              <h1 className="lp-hero-title lp-anim">SAFESPHERE <em>AI</em></h1>
              <p className="lp-hero-sub lp-anim">Intelligent Industrial Safety</p>
              <div className="lp-tagline lp-anim">
                <span>Predict.</span><span>Detect.</span><span>Prevent.</span><span>Protect.</span>
              </div>
              <p className="lp-hero-lede lp-anim">
                One operational picture for industrial safety. Connect recorded video, PPE observations, zone risk,
                predictive scenarios and incident response in a single premium command experience.
              </p>
              <div className="lp-cta-row lp-anim">
                <Link to="/app/command" className="lp-btn lp-btn-primary">Explore Command Center <ArrowRight size={15} /></Link>
                <Link to="/video-intelligence" className="lp-btn lp-btn-emerald"><Clapperboard size={15} /> Experience Video Intelligence</Link>
              </div>
              <div className="lp-hero-trust lp-anim">
                <span><ShieldCheck size={14} color="#6ce7ba" /> Playable demo clips</span>
                <span><Activity size={14} color="#e4c993" /> {completedSessions} analysed video session{completedSessions === 1 ? "" : "s"}</span>
                <span><Zap size={14} color="#6ce7ba" /> Instant scenario modelling</span>
              </div>
            </div>

            <div className="lp-visual">
              <div className="lp-orbit" />
              <div className="lp-visual-frame">
                <img src="/images/industrial/hero-plant.jpg" alt="Industrial warehouse floor with workers in high-visibility clothing" />
                <span className="lp-scan" />
                {HERO_BOXES.map((b) => (
                  <div key={b.label} className={`hud-box ${b.warn ? "warn" : ""}`} style={{ left: b.left, top: b.top, width: b.width, height: b.height }}>
                    <span>{b.label}</span>
                  </div>
                ))}
                <div className="lp-visual-top">
                  <span className="lp-visual-pill"><span className="dot" /> Visual intelligence preview</span>
                  <span className="lp-visual-pill">Illustrative overlay</span>
                </div>
                <div className="lp-visual-bottom">
                  <div className="lp-hud-metric"><div className="l">Safety Score</div><div className="v">{kpis?.safetyScore ?? 87}<em>/100</em></div></div>
                  <div className="lp-hud-metric"><div className="l">PPE Compliance</div><div className="v">{(kpis?.ppeCompliance ?? 94.2).toFixed(1)}<em>%</em></div></div>
                  <div className="lp-hud-metric"><div className="l">Risk Index</div><div className="v">{risk?.overall ?? 41}<em>{risk?.category ?? "GUARDED"}</em></div></div>
                </div>
              </div>
              <div className="lp-visual-float">
                <div className="ttl">Demo observation</div>
                <div className="msg">Pedestrian near forklift path in Loading Bay.</div>
                <div className="meta">High priority · 09:22 · Demonstration data</div>
              </div>
            </div>
          </div>

          <div className="lp-stat-strip">
            <div className="lp-stat-strip-inner">
              <div className="lp-stat"><span className="k">Workers monitored</span><span className="v">{kpis?.workersMonitored ?? 126}</span><span className="h">Across 6 plant zones · demo</span></div>
              <div className="lp-stat"><span className="k">PPE compliance</span><span className="v">{(kpis?.ppeCompliance ?? 94.2).toFixed(1)}<small>%</small></span><span className="h">Illustrative weekly sample</span></div>
              <div className="lp-stat"><span className="k">Open incidents</span><span className="v">{kpis?.activeIncidents ?? 2}</span><span className="h">Owner and action assigned</span></div>
              <div className="lp-stat"><span className="k">Resolved rate</span><span className="v">{kpis?.resolvedRate ?? 82}<small>%</small></span><span className="h">Corrective workflow demo</span></div>
            </div>
          </div>
        </div>
      </section>

      {/* INTERACTIVE OVERVIEW */}
      <section className="lp-section" id="overview">
        <div className="lp-container">
          <div className="lp-section-head">
            <div className="left">
              <div className="section-kicker">Interactive safety overview</div>
              <h2 className="lp-h2">See the whole plant. <em>Focus on what matters.</em></h2>
              <p>Choose a capability to see how SafeSphere turns observations into decisions. Every number below is clearly labelled demonstration data.</p>
            </div>
          </div>
          <div className="lp-overview-grid">
            <div className="lp-tab-list">
              {OVERVIEW.map((o, i) => (
                <button key={o.key} type="button" className={`lp-tab ${tab === i ? "active" : ""}`} onClick={() => setTab(i)}>
                  <span className="ic"><o.icon size={17} /></span>
                  <span><span className="t">{o.label}</span><span className="d">{o.desc}</span></span>
                </button>
              ))}
              <Link to={active.key === "risk" ? "/app/risk" : active.key === "twin" ? "/app/twin" : active.key === "ppe" ? "/app/ppe" : "/video-intelligence"} className="lp-btn lp-btn-ghost" style={{ marginTop: 4 }}>
                Open {active.label} <ArrowRight size={14} />
              </Link>
            </div>
            <div className="lp-stage">
              <img src={active.image} alt={active.title} />
              <div className="lp-stage-top">
                <span className="lp-chip">Module preview</span>
                <span className="lp-chip gold">Demo data</span>
              </div>
              <div className="lp-stage-content">
                <span className="tag">Interactive overview</span>
                <h3>{active.title}</h3>
                <p>{active.desc}</p>
                <div className="lp-stage-list">{active.points.map((p) => <span key={p}>{p}</span>)}</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* COMMAND VIEW */}
      <section className="lp-section tight" id="intelligence" style={{ paddingTop: 0 }}>
        <div className="lp-container">
          <div className="lp-section-head">
            <div className="left">
              <div className="section-kicker">Intelligence overview</div>
              <h2 className="lp-h2">A command view that reads <em>at a glance.</em></h2>
              <p>This preview reads the same records as the Command Center from the SafeSphere API and database. Seeded facility records are labelled as demonstration data.</p>
            </div>
            <span className="lp-chip gold">Seeded data labelled</span>
          </div>
          <div className="lp-intel-grid">
            <div className="lp-intel-panel">
              <div className="lp-intel-head">
                <div>
                  <div style={{ fontSize: 10, letterSpacing: "0.16em", textTransform: "uppercase", color: "#8fa098", fontWeight: 700 }}>North Works · Demonstration Plant</div>
                  <div style={{ fontFamily: "'Plus Jakarta Sans', Inter, sans-serif", fontSize: 19, fontWeight: 800, marginTop: 4 }}>Safety performance snapshot</div>
                </div>
                <span className="lp-chip">14-day view</span>
              </div>
              <div className="lp-mini-kpis">
                <div className="lp-mini-kpi"><div className="k">Safety score</div><div className="v lp-kpi-emerald">{kpis?.safetyScore ?? 87}</div></div>
                <div className="lp-mini-kpi"><div className="k">Risk index</div><div className="v lp-kpi-gold">{risk?.overall ?? 41}</div></div>
                <div className="lp-mini-kpi"><div className="k">Critical hazards</div><div className="v lp-kpi-red">{kpis?.criticalHazards ?? 3}</div></div>
                <div className="lp-mini-kpi"><div className="k">Zone violations</div><div className="v">{kpis?.zoneViolations ?? 2}</div></div>
              </div>
              <ResponsiveContainer width="100%" height={200}>
                <AreaChart data={trend} margin={{ top: 8, right: 6, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="homeTrend" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#34d399" stopOpacity={0.38} /><stop offset="100%" stopColor="#34d399" stopOpacity={0.01} /></linearGradient>
                  </defs>
                  <XAxis dataKey="ts" tick={{ fill: "#7f9189", fontSize: 9 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ background: "#0f1714", border: "1px solid rgba(52,211,153,0.25)", borderRadius: 8, color: "#f5f2ea", fontSize: 11 }} />
                  <Area type="monotone" dataKey="score" name="Illustrative safety score" stroke="#34d399" strokeWidth={2.4} fill="url(#homeTrend)" />
                </AreaChart>
              </ResponsiveContainer>
              <div className="lp-legend"><span><i style={{ background: "#34d399" }} />Safety score (demo index)</span><span><i style={{ background: "#d9b878" }} />Not an operational measurement</span></div>
            </div>

            <div className="lp-intel-panel">
              <div className="lp-intel-head">
                <div style={{ fontFamily: "'Plus Jakarta Sans', Inter, sans-serif", fontSize: 16, fontWeight: 700 }}>Priority alerts</div>
                <span className="lp-chip gold">Simulated feed</span>
              </div>
              <div className="lp-feed">
                {(alerts.length ? alerts : [
                  { id: "AL-1", title: "Restricted-zone boundary crossed", severity: "critical", zone_id: "Weld Shop" },
                  { id: "AL-2", title: "Pedestrian proximity warning", severity: "high", zone_id: "Loading Bay" },
                  { id: "AL-3", title: "PPE observation needs review", severity: "high", zone_id: "Loading Bay" },
                ]).slice(0, 5).map((a: any) => (
                  <div className="lp-feed-item" key={a.id}>
                    <span className={`lp-feed-dot ${a.severity}`} />
                    <div><div className="lp-feed-title">{a.title}</div><div className="lp-feed-meta">{a.zone_id} · {a.camera_id || "CAM"} · {String(a.severity).toUpperCase()}</div></div>
                  </div>
                ))}
              </div>
              <div style={{ marginTop: 16 }}>
                <div style={{ fontSize: 10, letterSpacing: "0.14em", textTransform: "uppercase", color: "#8fa098", marginBottom: 9, fontWeight: 700 }}>Highest-risk zones (demo)</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
                  {topZones.map((z) => (
                    <div key={z.id}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5, marginBottom: 4 }}><span style={{ color: "#dce5e0" }}>{z.name}</span><span style={{ color: z.risk_score >= 70 ? "#ff8a95" : "#e4c993", fontWeight: 700 }}>{z.risk_score}</span></div>
                      <div style={{ height: 5, borderRadius: 99, background: "rgba(255,255,255,0.07)", overflow: "hidden" }}><div style={{ width: `${z.risk_score}%`, height: "100%", borderRadius: 99, background: z.risk_score >= 70 ? "linear-gradient(90deg,#d96b45,#ff6772)" : "linear-gradient(90deg,#2bbd88,#d9b878)" }} /></div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* PLATFORM CAPABILITIES */}
      <section className="lp-section" id="platform">
        <div className="lp-container">
          <div className="lp-section-head">
            <div className="left">
              <div className="section-kicker">Platform capabilities</div>
              <h2 className="lp-h2">Six connected safety capabilities. <em>One operating picture.</em></h2>
              <p>From detection to prevention, every module shares the same plant context, risk register and corrective workflow.</p>
            </div>
          </div>
          <div className="lp-module-grid">
            {MODULES.map((m) => (
              <article className="lp-module" key={m.n}>
                <div className="lp-module-img">
                  <img src={m.image} alt={m.title} loading="lazy" />
                  <span className="lp-module-num">{m.n} / 06</span>
                </div>
                <div className="lp-module-body">
                  <span className="lp-module-ic"><m.icon size={19} /></span>
                  <h3>{m.title}</h3>
                  <p>{m.desc}</p>
                  <span className={`lp-module-status ${m.demo ? "demo" : ""}`}><span style={{ width: 6, height: 6, borderRadius: 99, background: "currentColor", display: "inline-block" }} /> {m.status}</span>
                  <Link to={m.to} className="lp-module-link">Open module <ArrowRight size={13} /></Link>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* WORKFLOW */}
      <section className="lp-section tight" id="workflow" style={{ paddingTop: 0 }}>
        <div className="lp-container">
          <div className="lp-section-head">
            <div className="left">
              <div className="section-kicker">Closed-loop safety workflow</div>
              <h2 className="lp-h2">From first signal to <em>prevented incident.</em></h2>
              <p>The same six-step workflow powers every module in the platform.</p>
            </div>
          </div>
          <div className="lp-flow">
            {FLOW.map((s) => (
              <div className="lp-step" key={s.title}>
                <div className="lp-step-num"><s.icon size={20} /></div>
                <h4>{s.title}</h4>
                <p>{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="lp-container">
        <div className="lp-cta-band">
          <div>
            <span className="section-kicker">Ready for the walkthrough</span>
            <h2>Start in the Command Center. Then show the Video Intelligence workflow.</h2>
            <p>Open a live demo dashboard, explore every route, and play the complete video analysis review from upload to corrective action.</p>
            <div className="lp-cta-row">
              <Link to="/app/command" className="lp-btn lp-btn-primary">Explore Command Center <ArrowRight size={15} /></Link>
              <Link to="/video-intelligence" className="lp-btn lp-btn-emerald"><Clapperboard size={15} /> Experience Video Intelligence</Link>
            </div>
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="lp-footer">
        <div className="lp-container">
          <div className="lp-footer-grid">
            <div>
              <div className="lp-brand" style={{ marginBottom: 8 }}>
                <span className="lp-brand-mark">
                  <svg viewBox="0 0 24 24" width="19" height="19" fill="none" aria-hidden="true"><path d="M12 2.6 19.5 5.5v6c0 4.8-3 8.6-7.5 10.5C7.5 20.1 4.5 16.3 4.5 11.5v-6L12 2.6Z" stroke="#6ce7ba" strokeWidth="1.7" fill="rgba(52,211,153,0.12)" /><path d="M13 6.6 8.3 12.8h3.2l-.7 4.6 4.9-6.8h-3.2l.5-4Z" fill="#E9D3A3" /></svg>
                </span>
                <span><span className="lp-brand-name">SAFESPHERE AI</span><span className="lp-brand-sub">Predict · Detect · Prevent · Protect</span></span>
              </div>
              <p>Intelligent industrial worker safety and predictive risk platform. Facility records, video analysis sessions, incidents, settings and audit entries are stored in the SafeSphere database. Seeded facility records are tagged as demonstration data; video analysis runs real ONNX models on the backend.</p>
            </div>
            <div>
              <h5>Platform</h5>
              <Link to="/app/command">Command Center</Link>
              <Link to="/app/analytics">Safety Analytics</Link>
              <Link to="/app/twin">3D Digital Twin</Link>
              <Link to="/app/risk">Predictive Risk</Link>
            </div>
            <div>
              <h5>Intelligence</h5>
              <Link to="/video-intelligence">Video Intelligence</Link>
              <Link to="/app/ppe">PPE Intelligence</Link>
              <Link to="/app/incidents">Incident Intelligence</Link>
              <Link to="/app/copilot">SafeSphere Copilot</Link>
            </div>
            <div>
              <h5>Operations</h5>
              <Link to="/app/monitoring">Live Monitoring</Link>
              <Link to="/app/workforce">Workforce Safety</Link>
              <Link to="/app/compliance">Compliance Center</Link>
              <Link to="/app/reports">Reports</Link>
              <a href="https://www.osha.gov/personal-protective-equipment" target="_blank" rel="noreferrer">OSHA PPE reference ↗</a>
            </div>
          </div>
          <div className="lp-footer-bottom">
            <span>© 2026 SafeSphere AI · Full-stack safety intelligence platform · Seeded records are labelled as demonstration data.</span>
            <span>Demo footage credits: Matt Carracino (public domain), domdomegg (CC BY 4.0), Inke Pickhardt (CC BY 3.0).</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
