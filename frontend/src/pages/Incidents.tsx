import React, { useCallback, useEffect, useMemo, useState } from "react";
import * as api from "../lib/api";
import { useAnalysis } from "../context/AnalysisContext";
import { useAuth } from "../context/AuthContext";
import { useApp } from "../context/AppContext";
import { Card, Button, Badge, PageHeader, Spinner, Empty, DemoTag, SeverityBadge } from "../components/ui";

const STATUS_COLOR: Record<string, string> = {
  detected: "red",
  acknowledged: "amber",
  investigating: "gold",
  resolved: "green",
  closed: "steel",
};
const STATUS_LABEL: Record<string, string> = {
  detected: "Detected",
  acknowledged: "Acknowledged",
  investigating: "Investigating",
  resolved: "Resolved",
  closed: "Closed",
};

export default function Incidents() {
  const { mode, active } = useAnalysis();
  const { user } = useAuth();
  const { demoMode } = useApp();
  const [incidents, setIncidents] = useState<any[]>([]);
  const [selected, setSelected] = useState<any>(null);
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [severityFilter, setSeverityFilter] = useState("all");
  const [search, setSearch] = useState("");

  const load = useCallback(async (keepId?: string) => {
    setErr("");
    try {
      const rows = await api.get("/incidents?limit=500");
      const arr = Array.isArray(rows) ? rows : [];
      setIncidents(arr);
      const wanted = keepId || selected?.id;
      setSelected((cur: any) => arr.find((r: any) => r.id === (wanted || cur?.id)) || arr[0] || null);
    } catch (e: any) {
      setErr(e?.message || "Could not load incidents.");
    } finally {
      setLoading(false);
    }
  }, [selected?.id]);

  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const open = async (id: string) => {
    setMsg("");
    setErr("");
    try {
      setSelected(await api.get(`/incidents/${id}`));
    } catch (e: any) {
      setErr(e?.message || "Could not open the incident.");
    }
  };

  const update = async (nextStatus?: string) => {
    if (!selected) return;
    setMsg("");
    setErr("");
    const status = nextStatus || selected.status;
    if (nextStatus === "resolved" && !note.trim()) {
      setErr("A resolution note is required before an incident can be resolved.");
      return;
    }
    setBusy("update");
    try {
      const updated = await api.put(`/incidents/${selected.id}`, {
        status: nextStatus || undefined,
        note: note.trim() || undefined,
        actor: user?.name || "Supervisor",
      });
      setNote("");
      setMsg(nextStatus ? `Incident ${selected.id} moved to ${STATUS_LABEL[updated.status] || updated.status}.` : "Note added to the incident history.");
      await load(selected.id);
      setSelected(updated);
    } catch (e: any) {
      setErr(e?.message || "Could not update the incident.");
    } finally {
      setBusy("");
    }
  };

  const filtered = useMemo(() => incidents.filter((i) => {
    const q = search.trim().toLowerCase();
    const matchQ = !q || [i.id, i.title, i.zone_id, i.camera_id, i.tracking_id].some((v) => String(v || "").toLowerCase().includes(q));
    const matchS = statusFilter === "all" || i.status === statusFilter;
    const matchSev = severityFilter === "all" || i.severity === severityFilter;
    return matchQ && matchS && matchSev;
  }), [incidents, search, statusFilter, severityFilter]);

  const openCount = incidents.filter((i) => !["resolved", "closed"].includes(i.status)).length;
  const allowedNext: string[] = selected?.allowedNext || [];
  const videoFindings = (active?.events || []);

  return (
    <div className="p-6 space-y-5 page-rise">
      <PageHeader
        eyebrow="Incident Intelligence"
        title="Incident Intelligence"
        subtitle="Traceable incident workflow: detected → acknowledged → investigating → resolved → closed."
        tag={demoMode ? <DemoTag label="Seeded demo records" /> : <Badge color="green">Live records</Badge>}
        actions={<Button size="sm" variant="secondary" onClick={() => load()} disabled={loading}>{loading ? <Spinner /> : null} Refresh</Button>}
      />

      {mode === "video" && active?.status === "completed" && (
        <Card className="border-gold/20">
          <div className="text-xs text-gold mb-2">Video Analysis Mode · findings from “{active.title}” for review ({videoFindings.length})</div>
          <div className="space-y-1 max-h-40 overflow-y-auto scrollbar-thin">
            {videoFindings.map((ev: any) => (
              <div key={ev.id} className="text-xs text-silver border-l-2 border-gold/40 pl-2 py-0.5 flex justify-between gap-2">
                <span>{ev.frameTime?.toFixed?.(1)}s · {ev.title}</span>
                <span className="text-silver/70">{ev.severity} · {ev.reviewStatus}</span>
              </div>
            ))}
            {videoFindings.length === 0 && <div className="text-xs text-silver">This clip produced no findings.</div>}
          </div>
        </Card>
      )}

      {msg && <Card className="border-success/30"><div className="text-sm text-success">{msg}</div></Card>}
      {err && <Card className="border-critical/30"><div className="text-sm text-[#ff8a95]">{err}</div></Card>}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-silver">{loading ? "Loading incidents…" : `${incidents.length} incidents · ${openCount} open`}</div>
        <div className="flex flex-wrap items-center gap-2">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search ID, title, zone…" className="field !w-auto !py-1.5 !px-2.5 !text-xs w-52" aria-label="Search incidents" />
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="field !w-auto !py-1.5 !px-2.5 !text-xs" aria-label="Filter by status">
            <option value="all">All statuses</option>
            {Object.keys(STATUS_LABEL).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
          <select value={severityFilter} onChange={(e) => setSeverityFilter(e.target.value)} className="field !w-auto !py-1.5 !px-2.5 !text-xs" aria-label="Filter by severity">
            <option value="all">All severities</option>
            {["low", "medium", "high", "critical"].map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-1 space-y-2 max-h-[72vh] overflow-y-auto scrollbar-thin pr-1">
          {loading ? (
            <Card><div className="flex items-center gap-2 text-sm text-silver"><Spinner /> Loading…</div></Card>
          ) : filtered.length === 0 ? (
            <Empty>No incidents match these filters.</Empty>
          ) : filtered.map((inc) => (
            <button
              key={inc.id}
              type="button"
              onClick={() => open(inc.id)}
              className={`w-full text-left p-3 rounded-[12px] border transition-colors ${selected?.id === inc.id ? "border-gold/45 bg-gold/[0.07]" : "border-white/5 bg-graphite/40 hover:border-white/15"}`}
            >
              <div className="flex justify-between gap-2">
                <span className="text-sm font-medium truncate">{inc.title}</span>
                <SeverityBadge severity={inc.severity} />
              </div>
              <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                <Badge color={STATUS_COLOR[inc.status] || "steel"}>{STATUS_LABEL[inc.status] || inc.status}</Badge>
                <span className="text-[11px] text-silver">{inc.id} · {inc.zone_id}</span>
              </div>
              <div className="text-[11px] text-silver/75 mt-1">{new Date(inc.timestamp).toLocaleString()}</div>
            </button>
          ))}
        </div>

        <div className="lg:col-span-2">
          {selected ? (
            <Card>
              <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
                <div>
                  <div className="font-display font-semibold text-xl">{selected.title}</div>
                  <div className="text-xs text-silver mt-1">{selected.id} · logged {new Date(selected.timestamp).toLocaleString()}</div>
                </div>
                <div className="flex items-center gap-2"><SeverityBadge severity={selected.severity} /><Badge color={STATUS_COLOR[selected.status] || "steel"}>{STATUS_LABEL[selected.status] || selected.status}</Badge></div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-sm mb-4">
                <div className="p-2.5 bg-obsidian/40 rounded-[10px] border border-white/5"><div className="text-[10px] uppercase tracking-wider text-silver">Type</div><div className="mt-0.5">{selected.type || "—"}</div></div>
                <div className="p-2.5 bg-obsidian/40 rounded-[10px] border border-white/5"><div className="text-[10px] uppercase tracking-wider text-silver">Zone</div><div className="mt-0.5">{selected.zone_id || "—"}</div></div>
                <div className="p-2.5 bg-obsidian/40 rounded-[10px] border border-white/5"><div className="text-[10px] uppercase tracking-wider text-silver">Camera</div><div className="mt-0.5">{selected.camera_id || "—"}</div></div>
                <div className="p-2.5 bg-obsidian/40 rounded-[10px] border border-white/5"><div className="text-[10px] uppercase tracking-wider text-silver">Tracking ID</div><div className="mt-0.5">{selected.tracking_id || "—"}</div></div>
                <div className="p-2.5 bg-obsidian/40 rounded-[10px] border border-white/5"><div className="text-[10px] uppercase tracking-wider text-silver">Assigned to</div><div className="mt-0.5">{selected.assigned_to || "Unassigned"}</div></div>
                <div className="p-2.5 bg-obsidian/40 rounded-[10px] border border-white/5"><div className="text-[10px] uppercase tracking-wider text-silver">Next allowed</div><div className="mt-0.5">{allowedNext.length ? allowedNext.map((s) => STATUS_LABEL[s] || s).join(", ") : "None — closed"}</div></div>
              </div>

              <div className="text-sm mb-4 leading-relaxed text-ivory/90">{selected.description}</div>

              <div className="mb-4">
                <div className="text-[11px] uppercase tracking-wider text-silver mb-2">Workflow actions</div>
                <div className="flex flex-wrap gap-2">
                  {allowedNext.length === 0 && <span className="text-xs text-silver">This incident is closed. No further status change is allowed.</span>}
                  {allowedNext.map((s) => (
                    <Button key={s} variant={s === "resolved" ? "primary" : "secondary"} onClick={() => update(s)} disabled={busy === "update"}>
                      {busy === "update" ? <Spinner /> : null} Move to {STATUS_LABEL[s] || s}
                    </Button>
                  ))}
                </div>
                {allowedNext.includes("resolved") && <div className="text-[11px] text-amber mt-2">A resolution note is required to resolve this incident.</div>}
              </div>

              <div className="mb-4">
                <label htmlFor="incident-note" className="text-[11px] uppercase tracking-wider text-silver block mb-1.5">Investigation note</label>
                <textarea
                  id="incident-note"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Describe the check, the corrective action or the evidence reviewed…"
                  rows={3}
                  className="field w-full resize-y"
                />
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button variant="secondary" onClick={() => update()} disabled={busy === "update" || !note.trim()}><span>Add note</span></Button>
                  <span className="text-[11px] text-silver self-center">The note is saved to the incident history and audit log.</span>
                </div>
              </div>

              <div>
                <div className="font-display font-semibold mb-2">Audit history ({selected.actions?.length || 0})</div>
                {selected.actions?.length ? (
                  <div className="space-y-1.5 max-h-60 overflow-y-auto scrollbar-thin">
                    {selected.actions.slice().reverse().map((a: any, i: number) => (
                      <div key={i} className="text-xs text-silver border-l-2 border-gold/40 pl-3 py-1">
                        <span className="text-ivory">{a.actor}</span> — {a.note} <span className="text-silver/60">({a.ts ? new Date(a.ts).toLocaleString() : "—"})</span>
                      </div>
                    ))}
                  </div>
                ) : <div className="text-xs text-silver">No actions recorded yet. Acknowledge the incident to start the workflow.</div>}
              </div>
            </Card>
          ) : (
            <Card>{loading ? <div className="flex items-center gap-2 text-sm text-silver"><Spinner /> Loading incident…</div> : <Empty>Select an incident to investigate.</Empty>}</Card>
          )}
        </div>
      </div>
    </div>
  );
}
