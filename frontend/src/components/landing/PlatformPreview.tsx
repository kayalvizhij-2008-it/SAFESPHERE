import React from "react";
import { Link } from "react-router-dom";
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
  Users,
  Camera,
  ShieldCheck,
  Check,
  HardHat,
  MessageSquare,
} from "lucide-react";
import { Brand, BrandMark } from "./Brand";
import { Sparkline } from "./LandingCharts";
import type { Pt } from "./LandingCharts";

const NAV_ITEMS = [
  { label: "Command Center", icon: LayoutDashboard, active: true },
  { label: "3D Digital Twin", icon: Box },
  { label: "Live Monitoring", icon: Video },
  { label: "PPE Intelligence", icon: Shield },
  { label: "Restricted Zones", icon: AlertTriangle },
  { label: "Machine Proximity", icon: Cpu },
  { label: "Predictive Risk", icon: TrendingUp },
  { label: "Incident Intelligence", icon: FileText },
  { label: "Safety Analytics", icon: BarChart3 },
  { label: "Reports", icon: FileText },
  { label: "Settings", icon: Settings },
];

const TREND: Pt[] = [
  [3, 42],
  [30, 38],
  [58, 29],
  [86, 20],
  [116, 28],
  [146, 19],
  [172, 14],
  [196, 23],
];

const DETECTION_BARS = [18, 42, 20, 58, 34, 72, 30, 54, 46, 88, 60, 40, 66, 96];

export default function PlatformPreview() {
  return (
    <section className="ss-preview" aria-label="SafeSphere AI command center preview">
      <header className="pv-topbar">
        <Brand tagline className="pv-brand" />
        <div className="pv-controls">
          <span className="pv-pill">
            CIT Factory <ChevronDown />
          </span>
          <span className="pv-pill">
            Production Unit A <ChevronDown />
          </span>
          <span className="pv-pill pv-live">
            <i className="fc-dot-green" /> Live
          </span>
          <span className="pv-clock">
            <span>Mon, Dec 29, 2026</span>
            <b>14:37:28</b>
          </span>
          <Link to="/app/command" className="ss-iconbtn" aria-label="Open alerts">
            <Bell />
            <i className="ss-notif-dot" />
          </Link>
          <Link to="/app/settings" className="ss-avatar" aria-label="Open profile">
            RK
          </Link>
        </div>
      </header>

      <div className="pv-body">
        <aside className="pv-side" aria-label="Preview navigation">
          <div className="pv-nav">
            {NAV_ITEMS.map((item) => (
              <span key={item.label} className={`pv-nav-item ${item.active ? "is-active" : ""}`}>
                <item.icon />
                {item.label}
              </span>
            ))}
          </div>
          <div className="pv-mini-copilot">
            <div className="pv-mini-title">
              <span className="pv-mini-ico">
                <MessageSquare />
              </span>
              <b>
                SafeSphere
                <br />
                Copilot
              </b>
            </div>
            <div className="pv-mini-input">
              <BrandMark className="pv-mini-input-mark" />
              <span>Ask anything...</span>
              <i>
                <ArrowRight />
              </i>
            </div>
          </div>
        </aside>

        <div className="pv-main">
          <div className="pv-kpis">
            <div className="pv-kpi">
              <span className="pv-kpi-icon">
                <HardHat />
              </span>
              <div className="pv-kpi-copy">
                <div className="pv-kpi-label">PPE Compliance</div>
                <div className="pv-kpi-value-row">
                  <span className="pv-kpi-value">98.5%</span>
                  <span className="pv-kpi-delta">↑ 0.7%</span>
                </div>
              </div>
              <span className="pv-kpi-bar">
                <i style={{ width: "92%" }} />
              </span>
            </div>

            <div className="pv-kpi">
              <span className="pv-kpi-icon">
                <ShieldCheck />
              </span>
              <div className="pv-kpi-copy">
                <div className="pv-kpi-label">Overall Safety</div>
                <div className="pv-kpi-value-row">
                  <span className="pv-kpi-value">98.2%</span>
                  <span className="pv-kpi-delta">↑ 0.3%</span>
                </div>
              </div>
              <span className="pv-kpi-bar">
                <i style={{ width: "88%" }} />
              </span>
            </div>

            <div className="pv-kpi">
              <span className="pv-kpi-icon pv-kpi-icon-warn">
                <AlertTriangle />
              </span>
              <div className="pv-kpi-copy">
                <div className="pv-kpi-label">Active Incidents</div>
                <div className="pv-kpi-value-row">
                  <span className="pv-kpi-value">1</span>
                  <span className="pv-kpi-delta pv-kpi-delta-bad">↑ 50%</span>
                </div>
              </div>
              <span className="pv-kpi-bar">
                <i className="is-warn" style={{ width: "64%" }} />
              </span>
            </div>

            <div className="pv-kpi">
              <span className="pv-kpi-icon">
                <Users />
              </span>
              <div className="pv-kpi-copy">
                <div className="pv-kpi-label">Workers Monitored</div>
                <div className="pv-kpi-value-row">
                  <span className="pv-kpi-value">124</span>
                  <span className="pv-kpi-delta">↑ 2%</span>
                </div>
              </div>
              <span className="pv-kpi-bar">
                <i style={{ width: "78%" }} />
              </span>
            </div>

            <div className="pv-kpi pv-kpi-alert">
              <span className="pv-kpi-icon pv-kpi-icon-alert">
                <AlertTriangle />
              </span>
              <div className="pv-kpi-copy">
                <div className="pv-kpi-alert-title">Critical Alert</div>
                <div className="pv-kpi-alert-sub">Worker in Restricted Zone</div>
                <div className="pv-kpi-alert-meta">Zone: Z-04 · 14:36:52</div>
              </div>
              <Link to="/app/zones" className="pv-view-btn">
                View Details <ArrowRight />
              </Link>
            </div>
          </div>

          <div className="pv-scene">
            <img
              className="pv-scene-img"
              src="/images/landing/factory-floor.webp"
              alt="Factory floor with workers and autonomous forklifts"
            />
            <div className="pv-scene-shade" />

            <div className="pv-cam-chip">
              <span className="pv-cam-ico">
                <Camera />
              </span>
              <div>
                <b>Camera CAM-01</b>
                <span>
                  <Check /> Online
                </span>
              </div>
            </div>

            <div className="pv-zone">
              <div className="pv-zone-label">
                <AlertTriangle />
                <div>
                  <b>Restricted Zone</b>
                  <span>Z-04</span>
                </div>
              </div>
              <div className="pv-zone-stage">
                <div className="pv-zone-box" />
                <div className="pv-zone-marker">
                  <AlertTriangle />
                </div>
              </div>
            </div>

            <div className="pv-feed">
              <div className="pv-feed-head">
                <span>Live Camera Feed</span>
                <Link to="/app/monitoring">
                  View All <ArrowRight />
                </Link>
              </div>
              <div className="pv-feed-img">
                <img
                  src="/images/landing/feed-worker.webp"
                  alt="Worker inside a restricted zone seen in a camera feed"
                  loading="lazy"
                />
              </div>
            </div>
          </div>

          <div className="pv-bottom">
            <div className="pv-panel pv-risk-panel">
              <div className="pv-panel-title">Risk Distribution</div>
              <div className="pv-risk-body">
                <div className="pv-risk-donut-wrap">
                  <span className="pv-risk-donut" />
                  <b>18%</b>
                </div>
                <div className="pv-legend">
                  <span>
                    <i style={{ background: "#E84C3D" }} /> Critical
                  </span>
                  <span>
                    <i style={{ background: "#F47738" }} /> High
                  </span>
                  <span>
                    <i style={{ background: "#FFB547" }} /> Medium
                  </span>
                  <span>
                    <i style={{ background: "#F5E3B5" }} /> Low
                  </span>
                </div>
              </div>
            </div>

            <div className="pv-panel pv-trend-panel">
              <div className="pv-panel-title-row">
                <span className="pv-panel-title">Incident Trend</span>
                <span className="pv-trend-delta">
                  <i>↓</i> 12%
                </span>
              </div>
              <div className="pv-trend-chart">
                <Sparkline data={TREND} height={60} strokeWidth={2} />
              </div>
              <div className="pv-xlabels">
                {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
                  <span key={d}>{d}</span>
                ))}
              </div>
            </div>

            <div className="pv-panel pv-zones-panel">
              <div className="pv-panel-title">Zone Status</div>
              <div className="pv-zone-rows">
                <div className="pv-zone-row">
                  <span>Assembly Line</span>
                  <b className="is-safe">Safe</b>
                </div>
                <div className="pv-zone-row">
                  <span>Packaging Area</span>
                  <b className="is-watch">Watch</b>
                </div>
                <div className="pv-zone-row">
                  <span>Machine Zone</span>
                  <b className="is-critical">Critical</b>
                </div>
              </div>
            </div>

            <div className="pv-panel pv-globe-panel">
              <img
                src="/images/landing/globe.webp"
                alt=""
                aria-hidden="true"
                loading="lazy"
              />
              <div className="pv-globe-copy">
                <span>Factory</span>
                <span>Status</span>
                <b>Healthy</b>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
