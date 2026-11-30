"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ClipboardList, Clock3, GitBranch } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, BuildDetail, displayDate, duration, logSharePath, Note, Page, positive, TriageStatus } from "@/lib/api";
import { rememberBuild } from "@/lib/workspace";
import { AiAnalysis } from "./ai-analysis";
import { LogViewer, logLevel } from "./log-viewer";
import { ErrorState, Pager, Status } from "./ui";

export function RunDetail({ id }: { id: string }) {
  const router = useRouter();
  const search = useSearchParams();
  const position = search.toString();
  const runId = positive(id, Number.MAX_SAFE_INTEGER);
  const requestedStep = positive(search.get("step"), Number.MAX_SAFE_INTEGER);
  const anchor = positive(search.get("line"), 2147483647);
  const page = positive(search.get("page"), 100000) ?? 1;
  const keyword = (search.get("q") ?? "").trim().slice(0, 120);
  const level = logLevel(search.get("level"));
  const wrap = search.get("wrap") === "1";
  const build = useQuery({
    queryKey: ["build", runId],
    queryFn: ({ signal }) => api<BuildDetail>("builds/" + runId + "/", { signal }),
    enabled: runId !== undefined,
    refetchInterval: ({ state }) => state.data?.status === "running" ? 5000 : false,
  });

  const record = build.data;
  const buildId = record?.id;
  const buildTitle = record?.title;

  useEffect(() => {
    if (buildId !== undefined && buildTitle) rememberBuild({ id: buildId, title: buildTitle, position });
  }, [buildId, buildTitle, position]);

  function path(params: URLSearchParams) {
    return "/builds/" + id + (params.size ? "?" + params.toString() : "");
  }

  function updatedParams(values: Record<string, string>) {
    const params = new URLSearchParams(position);
    for (const [key, value] of Object.entries(values)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    return params;
  }

  function update(values: Record<string, string>) {
    router.push(path(updatedParams(values)), { scroll: false });
  }

  const step = record?.steps.find((item) => item.id === requestedStep)
    ?? record?.steps.find((item) => item.status === "failed")
    ?? record?.steps[0];
  const hasAnalysis = record?.status === "failed";
  const firstPanel = step ? "logs" : hasAnalysis ? "ai" : "notes";
  const panel = search.get("view");
  const activePanel = panel === "notes" || (panel === "ai" && hasAnalysis) || (panel === "logs" && step)
    ? panel : firstPanel;
  const panels = [
    ...(step ? [{ id: "logs", label: "Logs" }] : []),
    ...(hasAnalysis ? [{ id: "ai", label: "AI" }] : []),
    { id: "notes", label: "Notes" },
  ];

  return (
    <>
      <Link href="/" className="back-link"><ArrowLeft size={15} /> All builds</Link>
      {runId === undefined && <h1>Build not found</h1>}
      {runId !== undefined && build.isPending && <p className="loading" role="status">Loading build…</p>}
      {build.isError && <ErrorState error={build.error} retry={() => void build.refetch()} />}
      {record && (
        <>
          <div className="page-heading detail-heading">
            <div>
              <p className="run-kicker">{record.repository} / {record.workflow} / #{record.id}</p>
              <h1>{record.title}</h1>
              <div className="run-facts">
                <span><GitBranch size={15} />{record.branch}</span><code>{record.commit_sha.slice(0, 7)}</code>
                <span><Clock3 size={15} />{duration(record.duration_seconds)}</span>
                <time dateTime={record.started_at}>{displayDate(record.started_at)}</time>
                {record.github_run_url && <a className="evidence-link" href={record.github_run_url}>View GitHub run attempt</a>}
              </div>
            </div>
            <Status value={record.status} />
          </div>
          {panels.length > 1 && (
            <div className="workspace-tabs tabs" role="group" aria-label="Workspace panel">
              {panels.map(({ id, label }) => (
                <button key={id} type="button" aria-pressed={activePanel === id}
                  aria-controls={"workspace-" + id} onClick={() => update({ view: id === firstPanel ? "" : id })}>
                  {label}
                </button>
              ))}
            </div>
          )}
          <div className={"triage-workspace" + (step ? "" : " without-logs")}>
            {step && (
              <div id="workspace-logs" className="workspace-log-area" data-active={activePanel === "logs"}>
                <section className="panel steps-panel" aria-labelledby="steps-title">
                  <div className="panel-heading"><h2 id="steps-title">Pipeline steps</h2></div>
                  <ol>
                    {record.steps.map((item) => (
                      <li key={item.id}>
                        <button type="button" aria-pressed={step.id === item.id}
                          onClick={() => update({ step: String(item.id), line: "", page: "" })}>
                          <span>{item.name}<small>{duration(item.duration_seconds)}</small></span><Status value={item.status} />
                        </button>
                      </li>
                    ))}
                  </ol>
                </section>
                <LogViewer
                  key={step.id} buildId={record.id} stepId={step.id} name={step.name}
                  running={step.status === "running"} page={page} anchor={step.id === requestedStep ? anchor : undefined}
                  keyword={keyword} level={level} wrap={wrap} update={update}
                  lineUrl={(number) => logSharePath(record.id, step.id, number)}
                />
              </div>
            )}
            {hasAnalysis && (
              <div id="workspace-ai" className="workspace-ai" data-active={activePanel === "ai"}>
                <AiAnalysis
                  buildId={record.id}
                  lineUrl={(stepId, line) => path(updatedParams({
                    step: String(stepId), line: String(line), view: "", page: stepId === step?.id ? search.get("page") ?? "" : "",
                  })) + "#log-title"}
                />
              </div>
            )}
            <div id="workspace-notes" className="workspace-notes" data-active={activePanel === "notes"}>
              <Notes key={record.id} buildId={record.id} triage={record.triage_status} />
            </div>
          </div>
        </>
      )}
    </>
  );
}

function Notes({ buildId, triage }: { buildId: number; triage: TriageStatus }) {
  const [body, setBody] = useState("");
  const [page, setPage] = useState(1);
  const client = useQueryClient();
  const base = "builds/" + buildId + "/";
  const notes = useQuery({
    queryKey: ["notes", buildId, page],
    queryFn: ({ signal }) => api<Page<Note>>(base + "notes/?page=" + page, { signal }),
  });
  const create = useMutation({
    mutationFn: (note: string) => api<Note>(base + "notes/", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body: note }),
    }),
    onSuccess: async () => {
      setBody("");
      setPage(1);
      await client.invalidateQueries({ queryKey: ["notes", buildId] });
    },
  });
  const change = useMutation({
    mutationFn: (status: TriageStatus) => api<{ triage_status: TriageStatus }>(base, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ triage_status: status }),
    }),
    onSuccess: async (result) => {
      client.setQueryData<BuildDetail>(["build", buildId], (current) => current && { ...current, ...result });
      await client.invalidateQueries({ queryKey: ["build", buildId] });
    },
  });

  return (
    <section className="panel notes-panel" aria-labelledby="notes-title">
      <div className="panel-heading">
        <h2 id="notes-title"><ClipboardList size={17} /> Investigation notes</h2>
        <label className="select-wrap"><span className="sr-only">Triage state</span><select value={triage} disabled={change.isPending} onChange={(event) => change.mutate(event.target.value as TriageStatus)}>
          <option value="open">Open</option><option value="investigating">Investigating</option><option value="resolved">Resolved</option>
        </select></label>
      </div>
      <form className="note-form" onSubmit={(event) => {
        event.preventDefault();
        if (body.trim()) create.mutate(body.trim());
      }}>
        <label htmlFor="note">Add a note</label>
        <textarea id="note" value={body} placeholder="What did you find?" maxLength={2000} onChange={(event) => setBody(event.target.value)} />
        <button className="button primary" type="submit" disabled={!body.trim() || create.isPending}>{create.isPending ? "Saving…" : "Save note"}</button>
        {create.isError && <p className="form-error" role="alert">{create.error.message}</p>}
        {change.isError && <p className="form-error" role="alert">{change.error.message}</p>}
      </form>
      {notes.isError && <ErrorState error={notes.error} retry={() => void notes.refetch()} />}
      {notes.data && (
        <>
          {notes.data.items.length ? <ul className="note-list">{notes.data.items.map((note) => (
            <li key={note.id}><time dateTime={note.created_at}>{displayDate(note.created_at)}</time><p>{note.body}</p></li>
          ))}</ul> : <p className="empty-note">No investigation notes yet.</p>}
          {notes.data.total > notes.data.page_size && <Pager result={notes.data} change={setPage} />}
        </>
      )}
    </section>
  );
}
