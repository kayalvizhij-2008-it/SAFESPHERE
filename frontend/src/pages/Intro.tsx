import { Link } from "react-router-dom";
import { ArrowRight, Play, ShieldCheck, Clock, Activity } from "lucide-react";
import "../landing.css";
import { Brand } from "../components/landing/Brand";
import PlatformPreview from "../components/landing/PlatformPreview";
import {
  LiveMonitoringCard,
  PPECard,
  PredictiveRiskCard,
  IncidentCard,
  AnalyticsCard,
  CopilotCard,
} from "../components/landing/FeatureCards";

function scrollTo(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
}

const HERO_STATS = [
  { value: "99.2%", label: "Safety Accuracy", icon: ShieldCheck },
  { value: "<1s", label: "Alert Time", icon: Clock },
  { value: "Real-time", label: "Monitoring", icon: Activity },
];

export default function Intro() {
  return (
    <div className="ss-landing" id="top">
      <div className="ss-ambient" aria-hidden="true" />

      <div className="ss-hero-wrap">
        <section className="ss-hero" aria-label="SafeSphere AI introduction">
          <img
            className="ss-hero-img"
            src="/images/landing/hero-refinery.webp"
            alt=""
            aria-hidden="true"
            fetchPriority="high"
          />
          <div className="ss-hero-shade" aria-hidden="true" />

          <div className="ss-hero-inner">
            <header className="ss-hero-nav">
              <button
                type="button"
                className="ss-hero-brand"
                onClick={() => scrollTo("top")}
                aria-label="SafeSphere AI, back to top"
              >
                <Brand />
              </button>

              <nav className="ss-nav-links" aria-label="Landing page sections">
                <button type="button" className="ss-nav-link is-active" onClick={() => scrollTo("top")}>
                  Home
                </button>
                <button type="button" className="ss-nav-link" onClick={() => scrollTo("features")}>
                  Features
                </button>
                <button type="button" className="ss-nav-link" onClick={() => scrollTo("platform")}>
                  About
                </button>
                <button type="button" className="ss-nav-link" onClick={() => scrollTo("features")}>
                  Solutions
                </button>
                <Link to="/app/copilot" className="ss-nav-link" aria-label="Contact SafeSphere Copilot">
                  Contact
                </Link>
              </nav>

              <Link to="/app/command" className="ss-nav-cta">
                Explore Platform <ArrowRight />
              </Link>
            </header>

            <div className="ss-hero-copy">
              <h1 className="ss-hero-title">
                <span className="ss-line">See the Risk.</span>
                <span className="ss-line ss-line-accent">Before it becomes</span>
                <span className="ss-line ss-line-accent">an incident.</span>
              </h1>
              <p className="ss-hero-sub">
                Transforming industrial surveillance into intelligent, predictive workplace safety.
              </p>
              <div className="ss-hero-actions">
                <Link to="/app/command" className="ss-btn ss-btn-gold">
                  Explore SafeSphere <ArrowRight />
                </Link>
                <Link to="/app/command" className="ss-btn ss-btn-ghost">
                  Enter Command Center
                </Link>
              </div>
            </div>

            <div className="ss-hero-bottom">
              <div className="ss-hero-stats">
                {HERO_STATS.map((stat) => (
                  <div className="ss-stat" key={stat.label}>
                    <span className="ss-stat-icon">
                      <stat.icon />
                    </span>
                    <span className="ss-stat-copy">
                      <strong>{stat.value}</strong>
                      <span>{stat.label}</span>
                    </span>
                  </div>
                ))}
              </div>

              <button type="button" className="ss-scroll" onClick={() => scrollTo("features")}>
                <i>
                  <Play />
                </i>
                Scroll to Explore
              </button>
            </div>
          </div>
        </section>

        <div className="ss-preview-shell" id="platform">
          <PlatformPreview />
        </div>
      </div>

      <section id="features" className="ss-features" aria-label="SafeSphere AI module previews">
        <div className="ss-feature-shell">
          <LiveMonitoringCard />
        </div>
        <div className="ss-feature-shell">
          <PPECard />
        </div>
        <div className="ss-feature-shell">
          <PredictiveRiskCard />
        </div>
        <div className="ss-feature-shell">
          <IncidentCard />
        </div>
        <div className="ss-feature-shell">
          <AnalyticsCard />
        </div>
        <div className="ss-feature-shell">
          <CopilotCard />
        </div>
      </section>

      <footer className="ss-footer">
        <span>© 2026 SafeSphere AI · Industrial Safety Intelligence</span>
        <span>Interface previews use simulated demo data.</span>
      </footer>
    </div>
  );
}
