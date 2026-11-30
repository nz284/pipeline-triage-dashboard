import Link from "next/link";
import type { Analysis } from "@/lib/analysis";

function evidenceText(data: unknown) {
  if (typeof data === "object" && data !== null && "text" in data && typeof data.text === "string") {
    return data.text;
  }
  return JSON.stringify(data, null, 2);
}

export function AnalysisReport({ analysis, lineUrl }: {
  analysis: Analysis;
  lineUrl: (step: number, line: number) => string;
}) {
  const report = analysis.report;
  if (!report) return null;
  const evidence = analysis.evidence?.filter((item) => report.evidenceIds.includes(item.id)) ?? [];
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
      {evidence.map((item) => (
        <details key={item.id} className="analysis-evidence" open={analysis.mode === "demo"}>
          <summary>{item.id} · {item.location}</summary>
          <pre>{evidenceText(item.data)}</pre>
          {item.step_id !== undefined && item.line !== undefined && (
            <Link className="evidence-link" href={lineUrl(item.step_id, item.line)}>
              Open log line {item.line}
            </Link>
          )}
        </details>
      ))}
    </div>
  );
}
