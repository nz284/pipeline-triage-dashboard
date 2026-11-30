"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import type { ArchivedReport } from "@/lib/analysis";
import { useArchivedReport } from "@/lib/analysis-query";
import { logSharePath } from "@/lib/api";
import { isReportId } from "@/lib/workspace";
import { citedEvidence, CitedEvidence, evidenceText } from "./analysis-report";
import { ErrorState } from "./ui";

export function CompareReports() {
  const search = useSearchParams();
  const router = useRouter();
  const left = search.get("left");
  const right = search.get("right");
  const differences = search.get("differences") === "1";
  const valid = isReportId(left) && isReportId(right) && left !== right;
  const history = new URLSearchParams();
  if (valid) {
    history.append("compare", left);
    history.append("compare", right);
  }

  function showDifferences(value: boolean) {
    const next = new URLSearchParams(search.toString());
    if (value) next.set("differences", "1");
    else next.delete("differences");
    router.replace("/analysis-history/compare?" + next, { scroll: false });
  }

  return (
    <>
      <Link className="back-link" href={"/analysis-history" + (history.size ? "?" + history : "")}>
        <ArrowLeft size={15} /> Analysis history
      </Link>
      <div className="page-heading">
        <div><h1>Compare reports</h1><p>Review two archived diagnoses side by side.</p></div>
        {valid && <label className="compare-choice"><input type="checkbox" checked={differences}
          onChange={(event) => showDifferences(event.target.checked)} /> Only show differences</label>}
      </div>
      {valid ? <Comparison leftId={left} rightId={right} differences={differences} /> : (
        <p className="loading">Choose two distinct reports in Analysis history to start a comparison.</p>
      )}
    </>
  );
}

function Comparison({ leftId, rightId, differences }: { leftId: string; rightId: string; differences: boolean }) {
  const leftQuery = useArchivedReport(leftId);
  const rightQuery = useArchivedReport(rightId);
  const left = leftQuery.data;
  const right = rightQuery.data;

  return (
    <>
      {leftQuery.isError && <ErrorState error={leftQuery.error} retry={() => void leftQuery.refetch()} />}
      {rightQuery.isError && <ErrorState error={rightQuery.error} retry={() => void rightQuery.refetch()} />}
      {(leftQuery.isPending || rightQuery.isPending) && <p className="loading" role="status">Loading reports…</p>}
      {left && right && <ReportRows left={left} right={right} differences={differences} />}
    </>
  );
}

type Field = {
  label: string;
  value: (record: ArchivedReport) => ReactNode;
  signature: (record: ArchivedReport) => unknown;
};

const fields: Field[] = [
  { label: "Category", value: (record) => record.analysis.report.category, signature: (record) => record.analysis.report.category },
  { label: "Certainty", value: (record) => record.analysis.report.certainty, signature: (record) => record.analysis.report.certainty },
  { label: "Diagnosis", value: (record) => record.analysis.report.summary, signature: (record) => record.analysis.report.summary },
  {
    label: "Cited evidence",
    value: (record) => {
      const evidence = citedEvidence(record.analysis);
      return evidence.length ? (
        <div className="analysis-report">
          <CitedEvidence evidence={evidence} lineUrl={(step, line) => logSharePath(record.build_id, step, line)} />
        </div>
      ) : "No cited evidence.";
    },
    signature: (record) => citedEvidence(record.analysis).map((item) => [item.kind, evidenceText(item.data)].join("|")).sort(),
  },
  {
    label: "Suggested next steps",
    value: (record) => record.analysis.report.recommendations.length
      ? <ul className="compare-recommendations">{record.analysis.report.recommendations.map((value, index) => <li key={index}>{value}</li>)}</ul>
      : "No suggested steps.",
    signature: (record) => record.analysis.report.recommendations,
  },
  {
    label: "Reviewer feedback",
    value: (record) => record.feedback ? (
      <div><strong>{record.feedback.verdict === "helpful" ? "Helpful" : "Needs correction"}</strong><p>{record.feedback.note}</p></div>
    ) : "No feedback yet.",
    signature: (record) => [record.feedback?.verdict, record.feedback?.note],
  },
];

function ReportRows({ left, right, differences }: { left: ArchivedReport; right: ArchivedReport; differences: boolean }) {
  const records = [left, right];
  const rows = fields.map((field) => ({
    ...field,
    changed: JSON.stringify(field.signature(left)) !== JSON.stringify(field.signature(right)),
  })).filter((field) => !differences || field.changed);
  return (
    <section className="panel comparison" aria-label="Report differences">
      <div className="comparison-columns comparison-header">
        {records.map((record) => (
          <div key={record.id}>
            <Link className="run-title" href={"/analysis-history/" + record.id}>{record.build_title}</Link>
            <p className="run-meta">{record.repository} · {record.branch} · {record.analysis.mode === "agent" ? "Agent report" : "Sample analysis"}</p>
          </div>
        ))}
      </div>
      {!rows.length && <p className="empty-note">No differences in the compared fields.</p>}
      {rows.map((row) => (
        <section className="comparison-field" key={row.label} aria-label={row.label} data-changed={row.changed}>
          <h2>{row.label}</h2>
          <div className="comparison-columns">
            {records.map((record) => (
              <div key={record.id} aria-label={record.build_title}>
                <p className="compare-side-title">{record.build_title}</p>
                {row.value(record)}
              </div>
            ))}
          </div>
        </section>
      ))}
    </section>
  );
}
