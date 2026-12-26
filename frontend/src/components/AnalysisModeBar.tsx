import React from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowRight, Clapperboard, Radio, X } from "lucide-react";
import { useAnalysis } from "../context/AnalysisContext";
import { Progress, RiskBadge, Spinner } from "./ui";

/** Shown on every page in Video Analysis Mode, so the active clip context is always visible. */
export default function AnalysisModeBar() {
  const location = useLocation();
  const { mode, setMode, active, activeId } = useAnalysis();

  if (location.pathname.startsWith("/video-intelligence")) return null;
  if (mode !== "video") return null;

  const completed = active?.status === "completed";
  const running = active?.status === "queued" || active?.status === "processing";

  return (
    <div className="mx-4 md:mx-6 lg:mx-8 mt-4">
      <div className="glass-strong rounded-glass px-4 py-3 flex flex-col gap-3 md:flex-row md:items-center md:justify-between border-gold/30 scan-sweep">
        <div className="flex items-start gap-3 min-w-0">
          <span className="mt-0.5 grid place-items-center w-8 h-8 rounded-control bg-gold/12 border border-gold/35 text-gold shrink-0">
            {running ? <Spinner /> : <Clapperboard size={16} />}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-bold tracking-[0.2em] text-gold uppercase">Video Analysis Mode</span>
              {completed && <RiskBadge category={active.risk?.category} score={active.risk?.score} />}
              {active?.meta?.isLibraryClip && <span className="demo-tag">Demo clip</span>}
            </div>
            {active ? (
              <div className="text-sm text-ivory mt-1 truncate">
                <span className="font-medium">{active.title}</span>
                <span className="text-silver"> · {active.id}</span>
                {completed && (
                  <span className="text-silver">
                    {" "}· {active.summary?.eventsTotal ?? 0} finding(s) · {active.summary?.workersDetected ?? 0} worker track(s)
                  </span>
                )}
                {running && <span className="text-silver"> · {active.stageLabel || active.status} ({active.progress || 0}%)</span>}
                {active.status === "failed" && <span className="text-[#ff8a95]"> · Analysis failed</span>}
                {active.status === "ready" && <span className="text-silver"> · Ready to analyse</span>}
              </div>
            ) : (
              <div className="text-sm text-silver mt-1">
                {activeId ? "Loading the selected clip…" : "No clip selected. Open Video Intelligence to upload, pick a demo clip, or select a saved session."}
              </div>
            )}
            {running && <Progress value={active.progress || 0} className="mt-2 max-w-md" />}
            {completed && (
              <div className="text-[11.5px] text-silver mt-1">
                Live facility pages are now showing clip-derived results where available. PPE, restricted zones and machine clearance are not measured for uploaded video.
              </div>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Link to="/video-intelligence" className="btn btn-gold text-xs">
            Open Video Intelligence <ArrowRight size={14} />
          </Link>
          <button type="button" onClick={() => setMode("live")} className="btn btn-quiet text-xs" title="Return to facility data">
            <Radio size={14} /> <span className="hidden sm:inline">Live facility</span><X size={13} className="sm:hidden" />
          </button>
        </div>
      </div>
    </div>
  );
}
