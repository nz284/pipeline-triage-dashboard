"use client";

import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type { FormEvent } from "react";
import type { ArchivedReport } from "@/lib/analysis";
import { api, displayDate, type Page, positive } from "@/lib/api";
import { ErrorState, Pager } from "./ui";

export function AnalysisHistory() {
  const router = useRouter();
  const search = useSearchParams();
  const keyword = search.get("q") ?? "";
  const mode = search.get("mode") ?? "";
  const page = positive(search.get("page"), 1000) ?? 1;

  function update(values: Record<string, string>) {
    const params = new URLSearchParams(search.toString());
    for (const [key, value] of Object.entries(values)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    router.push("/analysis-history" + (params.size ? "?" + params.toString() : ""), { scroll: false });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get("q") ?? "").trim();
    update({ q: value, page: "" });
  }

  const params = new URLSearchParams({ page: String(page) });
  if (keyword) params.set("q", keyword);
  if (mode) params.set("mode", mode);
  const query = useQuery({
    queryKey: ["analysis-history", params.toString()],
    queryFn: ({ signal }) => api<Page<ArchivedReport>>("analysis-history/?" + params, { signal }),
  });

  return (
    <>
      <div className="page-heading">
        <div><h1>Analysis history</h1><p>Search saved diagnoses and their cited evidence across builds.</p></div>
      </div>
      <section className="panel" aria-label="Saved reports">
        <div className="toolbar">
          <form onSubmit={submit} role="search" className="filters">
            <label className="searchbox history-search"><Search size={16} />
              <input key={keyword} name="q" aria-label="Search reports" placeholder="Search diagnoses and logs…" maxLength={120} defaultValue={keyword} />
            </label>
            <button type="submit" className="button">Search</button>
          </form>
          <label className="select-wrap">
            <span className="sr-only">Report source</span>
            <select value={mode} onChange={(event) => update({ mode: event.target.value, page: "" })}>
              <option value="">All sources</option>
              <option value="agent">Agent reports</option>
              <option value="demo">Samples</option>
            </select>
          </label>
        </div>
        {query.isPending && <p className="loading" role="status">Loading reports…</p>}
        {query.isError && <ErrorState error={query.error} retry={() => void query.refetch()} />}
        {query.data && (
          <>
            {query.data.items.length ? (
              <ul className="history-rows">
                {query.data.items.map((report) => (
                  <li key={report.id}>
                    <div className="history-row-title">
                      <Link className="run-title" href={"/analysis-history/" + report.id}>{report.build_title}</Link>
                      <time dateTime={report.stored_at}>{displayDate(report.stored_at)}</time>
                    </div>
                    <p className="run-meta">{report.repository} · {report.branch} · {report.analysis.report.category}</p>
                    <p className="history-summary">{report.analysis.report.summary}</p>
                    <p className="run-meta">
                      {report.analysis.mode === "agent" ? "Agent report" : "Sample analysis"}
                      {report.feedback && (report.feedback.verdict === "helpful" ? " · Helpful" : " · Needs correction")}
                    </p>
                  </li>
                ))}
              </ul>
            ) : <p className="loading">{keyword || mode ? "No reports match your search and filters." : "No archived reports yet. Start from a failed build to save a diagnosis."}</p>}
            <Pager result={query.data} change={(next) => update({ page: next === 1 ? "" : String(next) })} />
          </>
        )}
      </section>
    </>
  );
}
