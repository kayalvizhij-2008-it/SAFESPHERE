import React from "react";

export function BrandMark({ className = "" }: { className?: string }) {
  const rawId = React.useId();
  const id = `bm-${rawId.replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <svg className={className} viewBox="0 0 40 44" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="7" y1="4" x2="33" y2="40" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFE7A6" />
          <stop offset="0.5" stopColor="#FFB547" />
          <stop offset="1" stopColor="#E28B27" />
        </linearGradient>
      </defs>
      <path
        d="M20 2.8 35 8.2v11.2c0 9-5.8 16.1-15 19.8C10.8 35.5 5 28.4 5 19.4V8.2L20 2.8Z"
        fill="rgba(255,181,71,0.08)"
        stroke={`url(#${id})`}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path
        d="M21.8 10.2 11.7 23.1h6.4l-1.5 9.4 10.5-13.9h-6.8l1.5-8.4Z"
        fill={`url(#${id})`}
      />
    </svg>
  );
}

export function Brand({
  className = "",
  tagline = false,
}: {
  className?: string;
  tagline?: boolean;
}) {
  return (
    <span className={`ss-brand ${className}`}>
      <BrandMark className="ss-brand-mark" />
      <span className="ss-brand-copy">
        <span className="ss-brand-name">SafeSphere AI</span>
        {tagline && (
          <span className="ss-brand-tag">See the Risk. Before it Becomes an Incident.</span>
        )}
      </span>
    </span>
  );
}
