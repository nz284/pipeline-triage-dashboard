"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import Link from "next/link";
import { api } from "@/lib/api";
import type { Analysis } from "@/lib/analysis";
import { AnalysisReport } from "./analysis-report";
import { ErrorState } from "./ui";

function waiting(analysis?: Analysis) {
  return analysis?.status === "PENDING" || analysis?.status === "RUNNING";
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
    onSuccess: (result) => {
      client.setQueryData<Analysis>(queryKey, result);
      if (result.archive_id) void client.invalidateQueries({ queryKey: ["analysis-history"] });
    },
  });
  const result = query.data;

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
        {result && <AnalysisReport analysis={result} lineUrl={lineUrl} />}
        {result?.archive_id && (
          <Link className="evidence-link justify-self-start" href={"/analysis-history/" + result.archive_id}>
            Open archived report and feedback
          </Link>
        )}
        {result?.archive_available === false && <p className="analysis-mode">This result could not be saved to history.</p>}
      </div>
    </section>
  );
}
