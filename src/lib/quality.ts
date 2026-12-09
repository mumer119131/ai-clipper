import type { GenerationSettings } from "./generation-settings";

export type QualityIssue = { code: string; message: string };
export type QualityReport = {
  checkedAt: string;
  checks: string[];
  issues: QualityIssue[];
  technicalFailure: string | null;
};
export type RenderSnapshot = {
  settings: GenerationSettings;
  duration: number;
  introDuration: number;
  coldOpen: { start: number; length: number } | null;
  renderedAt: string;
  title?: string | null;
};

export function readQualityReport(json: string | null): QualityReport | null {
  try { return json ? JSON.parse(json) as QualityReport : null; } catch { return null; }
}

export function readRenderSnapshot(json: string | null): RenderSnapshot | null {
  try { return json ? JSON.parse(json) as RenderSnapshot : null; } catch { return null; }
}

export const qualityAllowsUpload = (status: string) => status === "passed" || status === "approved";

export function exportQualityStatus(report: QualityReport, skipManualReview: boolean) {
  if (report.technicalFailure) return "failed";
  return report.issues.length && !skipManualReview ? "review" : "passed";
}
