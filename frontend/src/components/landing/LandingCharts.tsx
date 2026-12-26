import React from "react";
import type { ReactNode } from "react";

export type Pt = [number, number];

export function smoothLine(points: Pt[]): string {
  if (points.length < 2) return "";
  let d = `M ${points[0][0]} ${points[0][1]}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C ${c1x} ${c1y}, ${c2x} ${c2y}, ${p2[0]} ${p2[1]}`;
  }
  return d;
}

/**
 * Ring gauge. The size is set by the CSS class on the wrapper so it can
 * scale with the container font size.
 */
export function Ring({
  value,
  from = "#FFE08A",
  to = "#FFA82E",
  track = "rgba(255,255,255,0.09)",
  className = "",
  children,
}: {
  value: number;
  from?: string;
  to?: string;
  track?: string;
  className?: string;
  children?: ReactNode;
}) {
  const gid = `rg-${React.useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const radius = 43;
  const circumference = 2 * Math.PI * radius;
  const pct = Math.max(0, Math.min(100, value));
  const dash = (pct / 100) * circumference;
  return (
    <div className={`ss-ring ${className}`}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <defs>
          <linearGradient id={gid} x1="16" y1="8" x2="84" y2="92" gradientUnits="userSpaceOnUse">
            <stop stopColor={from} />
            <stop offset="1" stopColor={to} />
          </linearGradient>
        </defs>
        <circle cx="50" cy="50" r={radius} fill="none" stroke={track} strokeWidth="7.5" />
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          stroke={`url(#${gid})`}
          strokeWidth="7.5"
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circumference}`}
          transform="rotate(-90 50 50)"
        />
      </svg>
      <div className="ss-ring-center">{children}</div>
    </div>
  );
}

/** Smooth area line chart drawn in a fixed viewBox and stretched to its wrapper. */
export function Sparkline({
  data,
  height = 80,
  width = 200,
  stroke = "#FFB547",
  fillFrom = "rgba(255,181,71,0.38)",
  fillTo = "rgba(255,181,71,0)",
  strokeWidth = 2,
  dots = [],
  className = "",
}: {
  data: Pt[];
  height?: number;
  width?: number;
  stroke?: string;
  fillFrom?: string;
  fillTo?: string;
  strokeWidth?: number;
  dots?: number[];
  className?: string;
}) {
  const gid = `sp-${React.useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const line = smoothLine(data);
  const first = data[0];
  const last = data[data.length - 1];
  const area = `${line} L ${last[0]} ${height} L ${first[0]} ${height} Z`;
  return (
    <svg
      className={className}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor={fillFrom} />
          <stop offset="1" stopColor={fillTo} />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gid})`} />
      {[0.25, 0.5, 0.75].map((f) => (
        <line
          key={f}
          x1="0"
          x2={width}
          y1={height * f}
          y2={height * f}
          stroke="rgba(255,255,255,0.055)"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        />
      ))}
      <path
        d={line}
        fill="none"
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      {dots.map((i) => {
        const p = data[i];
        if (!p) return null;
        return (
          <circle
            key={i}
            cx={p[0]}
            cy={p[1]}
            r={2.7}
            fill="#FFE2A0"
            stroke="#8A4C16"
            strokeWidth="1.2"
            vectorEffect="non-scaling-stroke"
          />
        );
      })}
    </svg>
  );
}

/** Small amber bar strip for the detection panel. */
export function MiniBars({ values, className = "" }: { values: number[]; className?: string }) {
  const gid = `mb-${React.useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const width = 200;
  const height = 80;
  const slot = width / values.length;
  const barW = slot * 0.52;
  return (
    <svg
      className={className}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#FFD36A" />
          <stop offset="1" stopColor="#F47738" />
        </linearGradient>
      </defs>
      <line
        x1="0"
        x2={width}
        y1={height - 2}
        y2={height - 2}
        stroke="rgba(244,240,232,0.16)"
        strokeWidth="1"
        vectorEffect="non-scaling-stroke"
      />
      {values.map((v, i) => {
        const h = Math.max(3, (v / 100) * (height - 8));
        const x = i * slot + (slot - barW) / 2;
        return (
          <rect
            key={i}
            x={x}
            y={height - 3 - h}
            width={barW}
            height={h}
            rx={1.6}
            fill={`url(#${gid})`}
            opacity={0.78 + (i % 3) * 0.08}
          />
        );
      })}
    </svg>
  );
}
