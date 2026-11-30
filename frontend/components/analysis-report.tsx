import Link from "next/link";
import type { Analysis, Evidence } from "@/lib/analysis";

export function evidenceText(data: unknown) {
  if (typeof data === "object" && data !== null && "text" in data && typeof data.text === "string") return data.text;
  return JSON.stringify(data, null, 2) ?? "";
}

export function citedEvidence(analysis: Analysis) {
  return analysis.evidence?.filter((item) => analysis.report?.evidenceIds.includes(item.id)) ?? [];
}

export function CitedEvidence({ evidence, lineUrl, open }: {
  evidence: Evidence[];
  lineUrl: (step: number, line: number) => string;
  open?: boolean;
}) {
  return <>{evidence.map((item) => (
    <details key={item.id} className="analysis-evidence" open={open}>
      <summary>{item.id} · {item.location}</summary>
      <pre>{evidenceText(item.data)}</pre>
      {item.step_id !== undefined && item.line !== undefined && (
        <Link className="evidence-link" href={lineUrl(item.step_id, item.line)}>
          Open log line {item.line}
        </Link>
      )}
    </details>
  ))}</>;
}

export function AnalysisReport({ analysis, lineUrl }: {
  analysis: Analysis;
  lineUrl: (step: number, line: number) => string;
}) {
  const report = analysis.report;
  if (!report) return null;
  const evidence = citedEvidence(analysis);
  return (
    <div className="analysis-report">
      <p className="report-meta">{report.category.replaceAll("_", " ")} · {report.certainty}</p>
      <div><h3>Diagnosis</h3><p>{report.summary}</p></div>
      {!!report.recommendations.length && (
        <div><h3>Suggested next steps</h3><ul>
          {report.recommendations.map((item, index) => <li key={index}>{item}</li>)}
        </ul></div>
      )}
      {!!evidence.length && <h3>Evidence</h3>}
      <CitedEvidence evidence={evidence} lineUrl={lineUrl} open={analysis.mode === "demo"} />
    </div>
  );
}
