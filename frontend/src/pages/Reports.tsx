import React from "react";
import { useAnalysis } from "../context/AnalysisContext";
import { Card, Title, Sub, Button, PageHeader } from "../components/ui";

export default function Reports() {
  const { active } = useAnalysis();
  const download = (kind: string, fmt: string) => {
    window.open(`/api/reports/${fmt}?kind=${kind}`, "_blank");
  };
  const kinds = ["incidents", "events", "ppe", "zones"];
  return (
    <div className="p-6 space-y-4">
      <PageHeader eyebrow="Reports" title="Reports" subtitle="Export safety reports as CSV or PDF." />
      {active?.status === "completed" && (
        <Card className="border-gold/20">
          <div className="font-display font-semibold mb-3">Video Analysis Report · {active.title}</div>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => window.open(active.reportUrls?.csv, "_blank")}>CSV</Button>
            <Button variant="secondary" onClick={() => window.open(active.reportUrls?.pdf, "_blank")}>PDF</Button>
            <Button variant="secondary" onClick={() => window.open(active.reportUrls?.json, "_blank")}>JSON</Button>
          </div>
        </Card>
      )}
      <Card>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {kinds.map((k) => (
            <div key={k} className="p-4 bg-obsidian/40 rounded border border-white/5">
              <div className="font-display font-semibold mb-3 capitalize">{k} Report</div>
              <div className="flex gap-2">
                <Button variant="secondary" onClick={() => download(k, "csv")}>CSV</Button>
                <Button variant="secondary" onClick={() => download(k, "pdf")}>PDF</Button>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
