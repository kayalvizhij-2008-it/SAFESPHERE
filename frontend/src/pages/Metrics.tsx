import React from "react";
import { PageHeader, Card, Title, Sub } from "../components/ui";

export default function Metrics() {
  return (
    <div className="p-6 space-y-4">
      <PageHeader eyebrow="Metrics" title="Model Metrics" subtitle="Honest measurement only. No synthetic accuracy figures." />
      <Card>
        <Title>Person detection (YOLOX-S)</Title>
        <Sub>Precision and recall require a hand-labelled test set. Match boxes at IoU 0.5, then compute TP/(TP+FP) and TP/(TP+FN). Sample size must be reported.</Sub>
        <div className="mt-4 text-sm text-steel">
          <div>Precision: <span className="text-ivory font-bold">Not measured</span></div>
          <div>Recall: <span className="text-ivory font-bold">Not measured</span></div>
          <div>Sample size (labelled images): <span className="text-ivory font-bold">0</span></div>
          <div className="text-xs mt-2">No test set has been labelled yet. These figures are not invented.</div>
        </div>
      </Card>
      <Card>
        <Title>PPE detection (nd_ppe_yolo11s)</Title>
        <Sub>Same protocol. Model reports test mAP50 0.932 from its own paper; that is the model author's number, not a measurement on our data.</Sub>
        <div className="mt-4 text-sm text-steel">
          <div>Precision: <span className="text-ivory font-bold">Not measured</span></div>
          <div>Recall: <span className="text-ivory font-bold">Not measured</span></div>
          <div>Sample size: <span className="text-ivory font-bold">0</span></div>
        </div>
      </Card>
    </div>
  );
}
