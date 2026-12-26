import React from "react";

export function Card({ children, className = "" }: any) {
  return <div className={`glass rounded-xl p-5 ${className}`}>{children}</div>;
}
export function Title({ children }: any) {
  return <h2 className="font-display text-2xl font-bold mb-1">{children}</h2>;
}
export function Sub({ children }: any) {
  return <p className="text-sm text-steel mb-4">{children}</p>;
}
export function Kpi({ label, value, hint }: any) {
  return (
    <Card>
      <div className="text-xs text-steel uppercase tracking-wider">{label}</div>
      <div className="text-3xl font-display font-bold mt-2 text-ivory">{value}</div>
      {hint && <div className="text-xs text-steel mt-1">{hint}</div>}
    </Card>
  );
}
export function Badge({ children, color = "amber" }: any) {
  const c: any = { amber: "bg-amber/15 text-amber border-amber/30", red: "bg-critical/15 text-critical border-critical/30", green: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30", steel: "bg-white/5 text-steel border-white/10" };
  return <span className={`text-xs px-2 py-0.5 rounded border ${c[color] || c.amber}`}>{children}</span>;
}
export function Button({ children, onClick, variant = "primary", className = "" }: any) {
  const base = "px-4 py-2 rounded text-sm font-medium transition";
  const v = variant === "primary" ? "bg-amber text-obsidian hover:bg-molten" : "border border-amber/40 text-amber hover:bg-amber/10";
  return <button onClick={onClick} className={`${base} ${v} ${className}`}>{children}</button>;
}
export function Empty({ children }: any) {
  return <div className="text-steel text-sm py-8 text-center">{children}</div>;
}
