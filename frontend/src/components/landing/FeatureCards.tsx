import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  Box,
  Video,
  Shield,
  AlertTriangle,
  Cpu,
  TrendingUp,
  FileText,
  BarChart3,
  Settings,
  Bell,
  ChevronDown,
  ArrowRight,
  Play,
  Users,
  ShieldCheck,
  Check,
  Camera,
  Maximize2,
} from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { Brand, BrandMark } from "./Brand";
import { Ring, Sparkline, MiniBars } from "./LandingCharts";
import type { Pt } from "./LandingCharts";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const RAIL = [LayoutDashboard, Box, Video, Shield, AlertTriangle, Cpu, TrendingUp, FileText, BarChart3, Settings];

function ClockView() {
  return (
    <span className="fc-clock">
      <span>Mon, Dec 29, 2026</span>
      <b>14:37:28</b>
    </span>
  );
}

function BellLink({ to, label }: { to: string; label: string }) {
  return (
    <Link to={to} className="ss-iconbtn" aria-label={label}>
      <Bell />
      <i className="ss-notif-dot" />
    </Link>
  );
}

function Card({
  to,
  className = "",
  decorative,
  children,
}: {
  to: string;
  className?: string;
  decorative?: ReactNode;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  return (
    <article
      className={`ss-card fc-card ${className}`}
      onClick={(e) => {
        const el = e.target as HTMLElement;
        if (el.closest("a,button,input,textarea,select,label,form")) return;
        navigate(to);
      }}
    >
      {decorative}
      {children}
    </article>
  );
}

function CardHead({ to, label, children }: { to: string; label: string; children?: ReactNode }) {
  return (
    <header className="fc-head">
      <Link to={to} className="fc-brand-link" aria-label={label}>
        <Brand />
      </Link>
      <div className="fc-head-tools">{children}</div>
    </header>
  );
}

function MiniRail({ active }: { active: number }) {
  return (
    <aside className="fc-rail" aria-hidden="true">
      {RAIL.map((Icon, i) => (
        <span key={i} className={`fc-rail-icon ${i === active ? "is-active" : ""}`}>
          <Icon />
        </span>
      ))}
    </aside>
  );
}

/* ------------------------------------------------------------------ */
/* 1. Live Monitoring                                                  */
/* ------------------------------------------------------------------ */

export function LiveMonitoringCard() {
  const cams = [
    {
      label: "CAM-01 - Production",
      img: "/images/landing/cam-production.webp",
      alt: "Production line camera preview",
    },
    {
      label: "CAM-02 - Assembly",
      img: "/images/landing/cam-assembly.webp",
      alt: "Assembly line camera preview",
    },
    {
      label: "CAM-03 - Packing",
      img: "/images/landing/cam-packing.webp",
      alt: "Packing line camera preview",
    },
    {
      label: "CAM-04 - Warehouse",
      img: "/images/landing/cam-warehouse.webp",
      alt: "Warehouse camera preview",
    },
  ];
  const detection = [
    { label: "Workers", value: "12", icon: Users },
    { label: "PPE Violations", value: "1", icon: ShieldCheck },
    { label: "Restricted Zone", value: "0", icon: AlertTriangle },
    { label: "Machine Alerts", value: "0", icon: Camera },
  ];
  return (
    <Card to="/app/monitoring" className="fc-card-live">
      <CardHead to="/app/monitoring" label="Open Live Monitoring">
        <span className="fc-pill">
          All Cameras <ChevronDown />
        </span>
        <span className="fc-pill fc-pill-live">
          <i className="fc-dot-green" /> Live
        </span>
        <ClockView />
        <BellLink to="/app/monitoring" label="Open monitoring alerts" />
      </CardHead>

      <div className="fc-live-grid">
        <div className="fc-cam-grid">
          {cams.map((cam) => (
            <div className="fc-cam" key={cam.label}>
              <div className="fc-cam-head">
                <span className="fc-cam-label">{cam.label}</span>
                <span className="fc-live-tag">
                  <i /> Live
                </span>
              </div>
              <div className="fc-cam-img">
                <img src={cam.img} alt={cam.alt} loading="lazy" />
              </div>
            </div>
          ))}
        </div>

        <aside className="fc-panel fc-detection">
          <h4>Detection Info</h4>
          <div className="fc-det-rows">
            {detection.map((row) => (
              <div className="fc-det-row" key={row.label}>
                <row.icon />
                <span>{row.label}</span>
                <b>{row.value}</b>
              </div>
            ))}
          </div>
          <div className="fc-det-chart">
            <MiniBars values={[16, 44, 22, 58, 34, 74, 28, 52, 46, 88, 60, 40, 68, 96]} />
          </div>
        </aside>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* 2. PPE Intelligence                                                 */
/* ------------------------------------------------------------------ */

const PPE_LINE: Pt[] = [
  [4, 54],
  [30, 58],
  [58, 38],
  [88, 24],
  [116, 44],
  [142, 34],
  [168, 24],
  [196, 38],
];

const VIOLATION_BARS = [
  { label: "Helmet", width: "82%", value: "12%" },
  { label: "Vest", width: "55%", value: "8%" },
  { label: "Others", width: "36%", value: "5%" },
];

export function PPECard() {
  return (
    <Card to="/app/ppe">
      <CardHead to="/app/ppe" label="Open PPE Intelligence">
        <span className="fc-pill">
          All Cameras <ChevronDown />
        </span>
        <ClockView />
        <BellLink to="/app/ppe" label="Open PPE alerts" />
      </CardHead>

      <div className="fc-layout">
        <MiniRail active={3} />
        <div className="fc-content">
          <div className="fc-title">
            <h3>
              <Link to="/app/ppe">PPE Intelligence</Link>
            </h3>
            <p>Track and ensure compliance across all zones.</p>
          </div>

          <div className="fc-ppe-grid">
            <div className="fc-ppe-left">
              <div className="fc-panel fc-ppe-chart">
                <Ring value={98.5} from="#FFE08A" to="#FFA82E" className="fc-ring">
                  <strong>98.5%</strong>
                  <span>Compliance</span>
                </Ring>
                <div className="fc-linewrap">
                  <span className="fc-pill fc-pill-mini">
                    Last 7 Days <ChevronDown />
                  </span>
                  <div className="fc-line-chart">
                    <Sparkline data={PPE_LINE} dots={[0, 1, 2, 4, 5, 6, 7]} />
                  </div>
                  <div className="fc-xlabels">
                    {DAYS.map((d) => (
                      <span key={d}>{d}</span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="fc-panel fc-violations">
                <h4>Violations by Type</h4>
                <div className="fc-vbars">
                  {VIOLATION_BARS.map((bar) => (
                    <div className="fc-vbar-row" key={bar.label}>
                      <span>{bar.label}</span>
                      <span className="fc-vbar-track">
                        <i className="fc-vbar-fill" style={{ width: bar.width }} />
                      </span>
                      <b>{bar.value}</b>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="fc-violation-card">
              <div className="fc-vio-img">
                <img
                  src="/images/landing/worker-violation.webp"
                  alt="Worker without the required helmet"
                  loading="lazy"
                />
              </div>
              <span className="fc-vio-kicker">Violation Detected</span>
              <strong className="fc-vio-title">No Helmet</strong>
              <span className="fc-vio-meta">CAM-03 • 14:36:52</span>
              <Link to="/app/ppe" className="fc-vio-btn">
                View Evidence <ArrowRight />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* 3. Predictive Risk Simulator                                        */
/* ------------------------------------------------------------------ */

const RISK_SPARK: Pt[] = [
  [2, 22],
  [34, 17],
  [62, 18],
  [94, 34],
  [126, 42],
  [152, 36],
  [178, 22],
  [198, 14],
];

function riskCategory(score: number): { label: string; className: string } {
  if (score < 35) return { label: "Low", className: "is-low" };
  if (score < 60) return { label: "Medium", className: "is-medium" };
  if (score < 80) return { label: "High", className: "is-high" };
  return { label: "Critical", className: "is-critical" };
}

function RiskSlider({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="fc-slider">
      <span className="fc-slider-top">
        <span>{label}</span>
        <b>{value}%</b>
      </span>
      <input
        type="range"
        min={0}
        max={100}
        value={value}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ "--p": `${value}%` } as CSSProperties}
      />
    </label>
  );
}

export function PredictiveRiskCard() {
  const [ppe, setPpe] = useState(90);
  const [activity, setActivity] = useState(80);
  const [load, setLoad] = useState(70);
  const [score, setScore] = useState(52);
  const category = riskCategory(score);

  const runSimulation = () => {
    const next = Math.round(0.6 * (100 - ppe) + 0.35 * activity + 0.25 * load + 0.5);
    setScore(Math.max(4, Math.min(98, next)));
  };

  const insights = [
    "Risk may increase in high activity shifts.",
    "Focus on PPE compliance in critical zones.",
    "Monitor machine proximity.",
  ];

  return (
    <Card
      to="/app/risk"
      className="fc-card-risk"
      decorative={
        <img
          className="fc-risk-deco"
          src="/images/landing/copilot-robot.webp"
          alt=""
          aria-hidden="true"
          loading="lazy"
        />
      }
    >
      <CardHead to="/app/risk" label="Open Predictive Risk">
        <ClockView />
        <BellLink to="/app/risk" label="Open risk alerts" />
        <Link to="/app/settings" className="ss-avatar" aria-label="Open profile">
          RK
        </Link>
      </CardHead>

      <div className="fc-layout">
        <MiniRail active={6} />
        <div className="fc-content">
          <div className="fc-title">
            <h3>
              <Link to="/app/risk">Predictive Risk Simulator</Link>
            </h3>
            <p>Simulate scenarios and understand potential risks.</p>
          </div>

          <div className="fc-risk-grid">
            <div className="fc-panel fc-params">
              <h4>Parameters</h4>
              <RiskSlider label="PPE Compliance" value={ppe} onChange={setPpe} />
              <RiskSlider label="Machine Activity" value={activity} onChange={setActivity} />
              <RiskSlider label="Shift Load" value={load} onChange={setLoad} />
              <button type="button" className="fc-run-btn" onClick={() => runSimulation()}>
                Run Simulation
              </button>
            </div>

            <div className="fc-panel fc-risk-result">
              <div className="fc-gauge-col">
                <Ring
                  value={100}
                  from="#FFE08A"
                  to="#F58B36"
                  track="rgba(255,255,255,0.07)"
                  className="fc-ring fc-ring-risk"
                >
                  <small>Risk Level</small>
                  <strong>{score}%</strong>
                  <em className={category.className}>{category.label}</em>
                </Ring>
                <div className="fc-risk-spark">
                  <Sparkline data={RISK_SPARK} height={60} strokeWidth={2} />
                </div>
              </div>

              <div className="fc-insights">
                <h4>Key Insights</h4>
                {insights.map((text) => (
                  <div className="fc-insight" key={text}>
                    <i>
                      <Check />
                    </i>
                    <span>{text}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* 4. Incident Intelligence                                            */
/* ------------------------------------------------------------------ */

const INCIDENTS = [
  {
    id: "INC-1047",
    type: "PPE Violation",
    severity: "High",
    severityClass: "sev-high",
    zone: "Z-04",
    time: "14:36:52",
    status: "Investigating",
    statusClass: "status-open",
  },
  {
    id: "INC-1046",
    type: "Zone Entry",
    severity: "Critical",
    severityClass: "sev-critical",
    zone: "Z-02",
    time: "14:32:11",
    status: "Resolved",
    statusClass: "status-done",
  },
  {
    id: "INC-1045",
    type: "Machine Proximity",
    severity: "Medium",
    severityClass: "sev-medium",
    zone: "Z-01",
    time: "14:28:33",
    status: "Resolved",
    statusClass: "status-done",
  },
];

export function IncidentCard() {
  return (
    <Card to="/app/incidents">
      <CardHead to="/app/incidents" label="Open Incident Intelligence">
        <ClockView />
        <BellLink to="/app/incidents" label="Open incident alerts" />
        <Link to="/app/settings" className="ss-avatar" aria-label="Open profile">
          RK
        </Link>
      </CardHead>

      <div className="fc-layout">
        <MiniRail active={7} />
        <div className="fc-content">
          <div className="fc-title">
            <h3>
              <Link to="/app/incidents">Incident Intelligence</Link>
            </h3>
            <p>Track, investigate and resolve incidents.</p>
          </div>

          <div className="fc-incident-grid">
            <div className="fc-panel fc-table">
              <div className="fc-table-head">
                <span>ID</span>
                <span>Type</span>
                <span>Severity</span>
                <span>Zone</span>
                <span>Time</span>
                <span>Status</span>
              </div>
              {INCIDENTS.map((inc) => (
                <div className="fc-table-row" key={inc.id}>
                  <span className="fc-inc-id">{inc.id}</span>
                  <span>{inc.type}</span>
                  <span className={inc.severityClass}>{inc.severity}</span>
                  <span>{inc.zone}</span>
                  <span>{inc.time}</span>
                  <span className={inc.statusClass}>{inc.status}</span>
                </div>
              ))}
            </div>

            <div className="fc-evidence">
              <div className="fc-evidence-img">
                <img
                  src="/images/landing/incident-evidence.webp"
                  alt="Worker inside a restricted zone with a detection box"
                  loading="lazy"
                />
              </div>
              <Link to="/app/incidents" className="fc-evidence-btn">
                <Play /> Play Evidence
              </Link>
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* 5. Safety Analytics                                                 */
/* ------------------------------------------------------------------ */

const ZONE_BARS = [
  { label: "2-01", value: 12 },
  { label: "2-02", value: 6 },
  { label: "2-03", value: 8 },
  { label: "2-04", value: 15 },
  { label: "2-05", value: 6 },
  { label: "2-06", value: 4 },
];

const ANALYTICS_TREND: Pt[] = [
  [4, 50],
  [30, 36],
  [58, 46],
  [86, 24],
  [114, 40],
  [142, 22],
  [168, 20],
  [196, 24],
];

export function AnalyticsCard() {
  return (
    <Card to="/app/analytics">
      <CardHead to="/app/analytics" label="Open Safety Analytics">
        <span className="fc-pill fc-pill-live">
          <i className="fc-dot-green" /> Live
        </span>
        <ClockView />
        <BellLink to="/app/analytics" label="Open analytics alerts" />
      </CardHead>

      <div className="fc-layout">
        <MiniRail active={8} />
        <div className="fc-content">
          <div className="fc-title-row">
            <div className="fc-title">
              <h3>
                <Link to="/app/analytics">Safety Analytics</Link>
              </h3>
              <p>Deep insights for a safer tomorrow.</p>
            </div>
            <span className="fc-pill fc-pill-range">
              This Month <ChevronDown />
            </span>
          </div>

          <div className="fc-analytics-grid">
            <div className="fc-panel fc-bars-panel">
              <h4>Incidents by Zone</h4>
              <div className="fc-bars-wrap">
                <div className="fc-yaxis" aria-hidden="true">
                  <span>15</span>
                  <span>10</span>
                  <span>5</span>
                  <span>0</span>
                </div>
                <div className="fc-bars">
                  {ZONE_BARS.map((b) => (
                    <div className="fc-bar-col" key={b.label}>
                      <div className="fc-bar-area">
                        <div className="fc-bar" style={{ height: `${(b.value / 16) * 100}%` }}>
                          <span className="fc-bar-val">{b.value}</span>
                        </div>
                      </div>
                      <span className="fc-bar-label">{b.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="fc-panel fc-score-panel">
              <h4>Safety Score</h4>
              <Ring
                value={98.2}
                from="#FFD36A"
                to="#5BD27B"
                track="rgba(255,255,255,0.08)"
                className="fc-ring fc-score-ring"
              >
                <strong>98.2%</strong>
              </Ring>
              <span className="fc-delta-up">↑ +0.3%</span>
            </div>

            <div className="fc-panel fc-trend-panel">
              <h4>PPE Compliance Trend</h4>
              <div className="fc-trend-chart">
                <Sparkline data={ANALYTICS_TREND} dots={[0, 1, 2, 3, 4, 5, 6, 7]} />
              </div>
              <div className="fc-xlabels">
                {DAYS.map((d) => (
                  <span key={d}>{d}</span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* 6. SafeSphere Copilot                                               */
/* ------------------------------------------------------------------ */

export function CopilotCard() {
  const navigate = useNavigate();
  const [question, setQuestion] = useState("");
  return (
    <Card
      to="/app/copilot"
      className="fc-copilot"
      decorative={
        <>
          <img
            className="fc-copilot-art"
            src="/images/landing/copilot-robot.webp"
            alt=""
            aria-hidden="true"
            loading="lazy"
          />
          <span className="fc-copilot-fade" aria-hidden="true" />
        </>
      }
    >
      <div className="fc-copilot-main">
        <header className="fc-copilot-head">
          <Link to="/app/copilot" className="fc-brand-link" aria-label="Open SafeSphere Copilot">
            <Brand />
          </Link>
          <span className="fc-copilot-online">
            <i className="fc-dot-green" /> Online
          </span>
          <Link to="/app/copilot" className="fc-expand" aria-label="Open Copilot in the app">
            <Maximize2 />
          </Link>
        </header>

        <div className="fc-chat">
          <div className="fc-msg-user">Which zone has the highest risk?</div>
          <div className="fc-msg-row">
            <span className="fc-bot-icon" aria-hidden="true">
              <ShieldCheck />
            </span>
            <div className="fc-msg-bot">
              <p>
                Zone Z-04 currently has the highest risk with a score of 87%, due to a worker
                entering a restricted area without a helmet.
              </p>
              <Link to="/app/zones" className="fc-details-btn">
                View Details <ArrowRight />
              </Link>
            </div>
          </div>
        </div>

        <form
          className="fc-ask"
          onSubmit={(e) => {
            e.preventDefault();
            navigate("/app/copilot");
          }}
        >
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask anything about your safety system..."
            aria-label="Ask anything about your safety system"
          />
          <button type="submit" aria-label="Open SafeSphere Copilot">
            <ArrowRight />
          </button>
        </form>
      </div>
    </Card>
  );
}
