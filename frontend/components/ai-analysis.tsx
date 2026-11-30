"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import Link from "next/link";
import { api } from "@/lib/api";
import { ErrorState } from "./ui";

type Evidence = {
  id: string;
  kind: string;
  location: string;
  data: unknown;
  step_id?: number;
  line?: number;
};

type Report = {
  category: string;
  certainty: string;
  summary: string;
  evidenceIds: string[];
  recommendations: string[];
};

type Analysis = {
  mode: "demo" | "agent" | "unavailable";
  status: "NOT_STARTED" | "PENDING" | "RUNNING" | "COMPLETED" | "FAILED";
  detail?: string;
  report?: Report | null;
  evidence?: Evidence[];
  error_code?: string | null;
};

function waiting(analysis?: Analysis) {
  return analysis?.status === "PENDING" || analysis?.status === "RUNNING";
}

function evidenceText(data: unknown) {
  if (typeof data === "object" && data !== null && "text" in data && typeof data.text === "string") {
    return data.text;
  }
  return JSON.stringify(data, null, 2);
}

export function AiAnalysis({ buildId, lineUrl }: {
  buildId: number;
  lineUrl: (step: number, line: number) => string;
}) {
  const path = "builds/" + buildId + "/analysis/";
  const queryKey = ["analysis", buildId];
  const client = useQueryClient();
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => api<Analysis>(path, { signal }),
    refetchOnWindowFocus: false,
    refetchInterval: ({ state }) => !state.error && waiting(state.data) ? 3000 : false,
  });
  const submit = useMutation({
    mutationFn: () => api<Analysis>(path, { method: "POST" }),
    onSuccess: (result) => client.setQueryData<Analysis>(queryKey, result),
  });
  const result = query.data;
  const report = result?.report;
  const evidence = result?.evidence?.filter((item) => report?.evidenceIds.includes(item.id)) ?? [];

  return (
    <section className="panel analysis-panel" aria-labelledby="analysis-title">
      <div className="panel-heading">
        <div>
          <h2 id="analysis-title"><Sparkles size={17} /> AI analysis</h2>
          {result?.mode === "demo" && <p className="analysis-mode">Sample analysis · No model call</p>}
          {result?.mode === "agent" && <p className="analysis-mode">CI Failure Agent</p>}
        </div>
        {result && result.mode !== "unavailable" && result.status === "NOT_STARTED" && (
          <button type="button" className="button primary" disabled={submit.isPending} onClick={() => submit.mutate()}>
            {submit.isPending ? "Submitting…" : result.mode === "demo" ? "Show sample analysis" : "Analyze failure"}
          </button>
        )}
      </div>
      {query.isError && <ErrorState error={query.error} retry={() => void query.refetch()} />}
      <div className="analysis-body">
        {query.isPending && <p role="status">Loading analysis…</p>}
        {submit.isError && <p role="alert" className="form-error">{submit.error.message}</p>}
        {result?.detail && <p>{result.detail}</p>}
        {result?.status === "PENDING" && <p role="status">Analysis queued.</p>}
        {result?.status === "RUNNING" && <p role="status">The agent is investigating this failure.</p>}
        {result?.status === "FAILED" && (
          <p role="alert" className="form-error">Analysis failed{result.error_code ? " (" + result.error_code + ")" : ""}.</p>
        )}
        {report && (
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
              <details key={item.id} className="analysis-evidence" open={result?.mode === "demo"}>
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
        )}
      </div>
    </section>
  );
}
