"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, MessageSquare, Sparkles } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { ArchivedReport, Feedback } from "@/lib/analysis";
import { useArchivedReport } from "@/lib/analysis-query";
import { api, displayDate, logSharePath } from "@/lib/api";
import { AnalysisReport } from "./analysis-report";
import { ErrorState } from "./ui";
import { FavoriteButton } from "./workspace-controls";

export function ArchivedAnalysis({ id }: { id: string }) {
  const query = useArchivedReport(id);
  const record = query.data;
  const buildUrl = record ? "/builds/" + record.build_id : "";

  return (
    <>
      <Link href="/analysis-history" className="back-link"><ArrowLeft size={15} /> Analysis history</Link>
      {query.isPending && <p className="loading" role="status">Loading report…</p>}
      {query.isError && <ErrorState error={query.error} retry={() => void query.refetch()} />}
      {record && (
        <>
          <div className="page-heading detail-heading">
            <div>
              <h1>{record.build_title}</h1>
              <p>{record.repository} · {record.branch} · <time dateTime={record.stored_at}>{displayDate(record.stored_at)}</time></p>
            </div>
            <div className="primary-nav">
              <FavoriteButton id={record.id} title={record.build_title} />
              <Link href={buildUrl} className="button">Open build</Link>
              {record.github_run_url && <a href={record.github_run_url} className="button">GitHub run</a>}
            </div>
          </div>
          <section className="panel" aria-labelledby="archive-title">
            <div className="panel-heading">
              <h2 id="archive-title"><Sparkles size={17} /> Archived diagnosis</h2>
              <p className="analysis-mode">{record.analysis.mode === "agent" ? "CI Failure Agent" : "Sample analysis · No model call"}</p>
            </div>
            <div className="analysis-body">
              <AnalysisReport analysis={record.analysis} lineUrl={(step, line) => logSharePath(record.build_id, step, line)} />
            </div>
          </section>
          <ReviewForm key={record.id} record={record} />
        </>
      )}
    </>
  );
}

function ReviewForm({ record }: { record: ArchivedReport }) {
  const [verdict, setVerdict] = useState<Feedback["verdict"] | "">(record.feedback?.verdict ?? "");
  const [note, setNote] = useState(record.feedback?.note ?? "");
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: () => api<ArchivedReport>("analysis-history/" + encodeURIComponent(record.id) + "/feedback/", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ verdict, note }),
    }),
    onSuccess: (updated) => {
      client.setQueryData(["archived-report", record.id], updated);
      void client.invalidateQueries({ queryKey: ["analysis-history"] });
    },
  });

  return (
    <section className="panel notes-panel" aria-labelledby="feedback-title">
      <div className="panel-heading"><h2 id="feedback-title"><MessageSquare size={17} /> Reviewer feedback</h2></div>
      <form className="note-form" onSubmit={(event) => {
        event.preventDefault();
        if (verdict) save.mutate();
      }}>
        <label className="feedback-choice">
          <span>Verdict</span>
          <span className="select-wrap">
            <select value={verdict} onChange={(event) => { setVerdict(event.target.value as typeof verdict); save.reset(); }} disabled={save.isPending}>
              <option value="">Select a verdict</option>
              <option value="helpful">Helpful</option>
              <option value="needs_review">Needs correction</option>
            </select>
          </span>
        </label>
        <label htmlFor="feedback-note">Feedback note</label>
        <textarea id="feedback-note" value={note} maxLength={1000} disabled={save.isPending} onChange={(event) => { setNote(event.target.value); save.reset(); }} />
        <button className="button primary" type="submit" disabled={!verdict || save.isPending}>{save.isPending ? "Saving…" : "Save feedback"}</button>
        {save.isSuccess && <p role="status">Feedback saved.</p>}
        {save.isError && <p role="alert" className="form-error">{save.error.message}</p>}
      </form>
    </section>
  );
}
