import React from "react";

export function cn(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

export function Card({ children, className = "", ...rest }: any) {
  return <div className={cn("glass rounded-glass p-5", className)} {...rest}>{children}</div>;
}

export function Title({ children, className = "" }: any) {
  return <h2 className={cn("font-display text-2xl md:text-[28px] font-bold tracking-tight", className)}>{children}</h2>;
}

export function Sub({ children, className = "" }: any) {
  return <p className={cn("text-sm text-silver mt-1", className)}>{children}</p>;
}

export function PageHeader({ title, subtitle, actions, tag, eyebrow }: any) {
  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        {eyebrow && <div className="text-[10px] font-semibold tracking-[0.22em] text-gold/80 uppercase mb-1.5">{eyebrow}</div>}
        <div className="flex flex-wrap items-center gap-3">
          <Title>{title}</Title>
          {tag}
        </div>
        {subtitle && <Sub>{subtitle}</Sub>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Kpi({ label, value, hint, tag, accent = "gold" }: any) {
  const bar: Record<string, string> = {
    gold: "from-gold to-amber",
    amber: "from-amber to-orange",
    red: "from-critical to-orange",
    green: "from-success to-gold",
    silver: "from-silver to-silver",
  };
  return (
    <Card className="p-4 md:p-5 overflow-hidden">
      <div className="flex items-start justify-between gap-2">
        <div className="text-[10.5px] text-silver uppercase tracking-[0.14em] font-medium">{label}</div>
        {tag}
      </div>
      <div className="text-[28px] md:text-[32px] leading-tight font-display font-bold mt-2 text-ivory tnum">{value}</div>
      {hint && <div className="text-[11.5px] text-silver/90 mt-1 leading-snug">{hint}</div>}
      <div className={cn("h-[2px] w-10 rounded-full mt-3 bg-gradient-to-r", bar[accent] || bar.gold)} />
    </Card>
  );
}

const badgeColors: Record<string, string> = {
  amber: "bg-amber/12 text-amber border-amber/35",
  gold: "bg-gold/12 text-gold border-gold/35",
  red: "bg-critical/15 text-[#ff8a95] border-critical/40",
  green: "bg-success/10 text-success border-success/30",
  steel: "bg-white/5 text-silver border-white/10",
  orange: "bg-orange/15 text-[#f29a63] border-orange/40",
};

export function Badge({ children, color = "gold", className = "" }: any) {
  return <span className={cn("text-[11px] px-2 py-0.5 rounded-pill border font-medium whitespace-nowrap", badgeColors[color] || badgeColors.gold, className)}>{children}</span>;
}

export function Pill({ children, className = "" }: any) {
  return <span className={cn("pill", className)}>{children}</span>;
}

export function DemoTag({ label = "Demo data", title }: { label?: string; title?: string }) {
  return (
    <span className="demo-tag" title={title || "This value comes from seeded demonstration data, not from a live source."}>
      <span className="w-1.5 h-1.5 rounded-full bg-amber" />
      {label}
    </span>
  );
}

export function Button({ children, onClick, variant = "primary", className = "", disabled, type = "button", title, ...rest }: any) {
  const v =
    variant === "primary" || variant === "gold" ? "btn-gold" :
    variant === "secondary" || variant === "ghost" ? "btn-ghost" :
    variant === "danger" ? "btn-danger" : "btn-quiet";
  return (
    <button type={type} onClick={onClick} disabled={disabled} title={title} className={cn("btn", v, className)} {...rest}>
      {children}
    </button>
  );
}

export function Empty({ children }: any) {
  return <div className="text-silver text-sm py-8 text-center border border-dashed border-white/10 rounded-[12px]">{children}</div>;
}

export function RangeTone({ value, label }: { value: number; label?: string }) {
  const pct = Math.max(0, Math.min(100, value || 0));
  const tone = pct >= 75 ? "from-critical to-orange" : pct >= 50 ? "from-orange to-amber" : pct >= 25 ? "from-amber to-gold" : "from-gold to-gold/40";
  return (
    <div className="w-full">
      <div className="h-2 rounded-pill bg-white/[0.06] overflow-hidden">
        <div className={cn("h-full rounded-pill bg-gradient-to-r transition-all duration-700", tone)} style={{ width: `${pct}%` }} />
      </div>
      {label && <div className="text-[11px] text-silver mt-1.5">{label}</div>}
    </div>
  );
}

export function Progress({ value, className = "" }: { value: number; className?: string }) {
  const pct = Math.max(0, Math.min(100, value || 0));
  return (
    <div className={cn("h-1.5 w-full rounded-pill bg-white/[0.07] overflow-hidden", className)}>
      <div className="h-full rounded-pill bg-gradient-to-r from-gold via-amber to-orange transition-all duration-500" style={{ width: `${pct}%` }} />
    </div>
  );
}

export function RiskBadge({ category, score }: { category?: string; score?: number }) {
  const c = String(category || "LOW").toUpperCase();
  const color = c === "CRITICAL" ? "red" : c === "HIGH" ? "orange" : c === "MEDIUM" ? "amber" : "green";
  return (
    <Badge color={color}>
      {c}{score !== undefined && score !== null ? ` · ${Number(score).toFixed(1)}` : ""}
    </Badge>
  );
}

export function SeverityBadge({ severity }: { severity?: string }) {
  const s = String(severity || "low").toLowerCase();
  const color = s === "critical" ? "red" : s === "high" ? "orange" : s === "medium" ? "amber" : "green";
  return <Badge color={color}>{s.charAt(0).toUpperCase() + s.slice(1)}</Badge>;
}

export function Spinner({ className = "" }: { className?: string }) {
  return (
    <span className={cn("inline-block w-4 h-4 rounded-full border-2 border-gold/30 border-t-gold spin-slow", className)} aria-hidden="true" />
  );
}

export function formatTime(seconds?: number | null) {
  if (seconds === undefined || seconds === null || Number.isNaN(Number(seconds))) return "—";
  const s = Math.max(0, Number(seconds));
  const m = Math.floor(s / 60);
  const rest = s - m * 60;
  return `${m}:${rest < 10 ? "0" : ""}${rest.toFixed(1)}`;
}
