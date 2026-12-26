export type ZoneStatus = "normal" | "warning" | "critical" | "inspection";
export type Severity = "low" | "medium" | "high" | "critical";

export interface Facility { id: string; name: string; location: string; }
export interface Site { id: string; facilityId: string; name: string; }
export interface Camera { id: string; siteId: string; name: string; status: "online" | "offline"; }
export interface Zone {
  id: string; siteId: string; name: string; kind: string;
  status: ZoneStatus; riskScore: number; workers: number; machines: number;
  polygon: [number, number][];
}
export interface Machine { id: string; siteId: string; zoneId: string; name: string; type: string; status: "running" | "idle" | "maintenance"; }
export interface Worker { id: string; trackingId: string; siteId: string; zoneId: string; ppe: { helmet: boolean; vest: boolean }; }

export interface Incident {
  id: string; type: string; severity: Severity; cameraId: string; zoneId: string;
  timestamp: string; trackingId?: string; status: "detected" | "reviewed" | "acknowledged" | "assigned" | "resolved" | "closed";
  title: string; description: string; evidence?: string; assignedTo?: string; actions: { ts: string; actor: string; note: string }[];
}

export interface Alert { id: string; severity: Severity; title: string; message: string; timestamp: string; acknowledged: boolean; }

export interface EventRecord {
  id: string; kind: "ppe" | "zone" | "proximity" | "incident"; severity: Severity;
  cameraId: string; zoneId: string; trackingId?: string; timestamp: string; meta: Record<string, any>;
}

export interface RiskScore {
  overall: number; category: string; dimensions: { severity: number; likelihood: number; exposure: number; persistence: number };
  factors: { label: string; value: number; note: string }[];
  trend: { ts: string; score: number }[];
}

export interface KPIs {
  overallStatus: "safe" | "attention" | "critical";
  activeIncidents: number; criticalHazards: number; workersMonitored: number;
  ppeCompliance: number; zoneViolations: number; proximityWarnings: number;
  avgAckMinutes: number; resolvedRate: number;
}
