"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ChevronDown, ChevronUp, ClipboardList, Clock3, GitBranch, Link2, Search, Terminal } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, useEffect, useRef, useState } from "react";
import { api, BuildDetail, displayDate, duration, LogLine, Note, Page, positive, TriageStatus } from "@/lib/api";
import { AiAnalysis } from "./ai-analysis";
import { ErrorState, Pager, Status } from "./ui";

export function RunDetail({ id }: { id: string }) {
  const router = useRouter();
  const search = useSearchParams();
  const runId = positive(id, Number.MAX_SAFE_INTEGER);
  const requestedStep = positive(search.get("step"), Number.MAX_SAFE_INTEGER);
  const anchor = positive(search.get("line"), 2147483647);
  const page = positive(search.get("page"), 100000) ?? 1;
  const keyword = (search.get("q") ?? "").trim();
  const build = useQuery({
    queryKey: ["build", runId],
    queryFn: ({ signal }) => api<BuildDetail>("builds/" + runId + "/", { signal }),
    enabled: runId !== undefined,
    refetchInterval: ({ state }) => state.data?.status === "running" ? 5000 : false,
  });

  function url(params: URLSearchParams) {
    return "/builds/" + id + (params.size ? "?" + params.toString() : "");
  }

  function update(values: Record<string, string>) {
    const params = new URLSearchParams(search.toString());
    Object.entries(values).forEach(([key, value]) => value ? params.set(key, value) : params.delete(key));
    router.push(url(params), { scroll: false });
  }

  const record = build.data;
  const step = record?.steps.find((item) => item.id === requestedStep)
    ?? record?.steps.find((item) => item.status === "failed")
    ?? record?.steps[0];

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
          {(!record.github_run_url || !!record.steps.length) && <div className="detail-grid">
            <section className="panel steps-panel" aria-labelledby="steps-title">
              <div className="panel-heading"><h2 id="steps-title">Pipeline steps</h2></div>
              <ol>
                {record.steps.map((item) => (
                  <li key={item.id}>
                    <button type="button" aria-pressed={step?.id === item.id} onClick={() => update({ step: String(item.id), q: "", line: "", page: "" })}>
                      <span>{item.name}<small>{duration(item.duration_seconds)}</small></span><Status value={item.status} />
                    </button>
                  </li>
                ))}
              </ol>
              {!record.steps.length && <p className="loading">Waiting for pipeline steps.</p>}
            </section>
            {step && (
              <LogViewer
                key={step.id} buildId={record.id} stepId={step.id} name={step.name}
                running={step.status === "running"} page={page} anchor={step.id === requestedStep ? anchor : undefined}
                keyword={keyword} update={update}
                lineUrl={(number) => url(new URLSearchParams({ step: String(step.id), line: String(number) }))}
              />
            )}
          </div>}
          {record.status === "failed" && (
            <AiAnalysis
              buildId={record.id}
              lineUrl={(stepId, line) => url(new URLSearchParams({ step: String(stepId), line: String(line) })) + "#log-title"}
            />
          )}
          <Notes buildId={record.id} triage={record.triage_status} />
        </>
      )}
    </>
  );
}

type LogViewerProps = {
  buildId: number;
  stepId: number;
  name: string;
  running: boolean;
  page: number;
  anchor?: number;
  keyword: string;
  update: (values: Record<string, string>) => void;
  lineUrl: (number: number) => string;
};

function LogViewer({ buildId, stepId, name, running, page, anchor, keyword, update, lineUrl }: LogViewerProps) {
  const [match, setMatch] = useState(0);
  const [shared, setShared] = useState("");
  const [copied, setCopied] = useState(false);
  const viewport = useRef<HTMLDivElement>(null);
  const params = new URLSearchParams({ page: String(page) });
  if (keyword) params.set("q", keyword);
  if (anchor) params.set("line", String(anchor));
  const logs = useQuery({
    queryKey: ["logs", buildId, stepId, params.toString()],
    queryFn: ({ signal }) => api<Page<LogLine>>("builds/" + buildId + "/steps/" + stepId + "/logs/?" + params, { signal }),
    refetchInterval: running ? 5000 : false,
  });
  const result = logs.data;
  const lines = result?.items;
  const selection = anchor ?? (keyword ? lines?.[match]?.number : undefined);

  useEffect(() => {
    if (!selection || !result) return;
    const container = viewport.current;
    const row = container?.querySelector<HTMLElement>("#line-" + selection);
    if (row && container) container.scrollTop = Math.max(0, row.offsetTop - container.clientHeight / 3);
  }, [result, selection]);

  function searchLogs(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMatch(0);
    update({ q: String(new FormData(event.currentTarget).get("q") ?? "").trim(), page: "", line: "" });
  }

  function moveMatch(direction: number) {
    if (lines?.length) setMatch((match + direction + lines.length) % lines.length);
  }

  async function shareLine(number: number) {
    const absolute = new URL(lineUrl(number), window.location.origin).toString();
    setShared(absolute);
    setCopied(false);
    try {
      await navigator.clipboard.writeText(absolute);
      setCopied(true);
    } catch {
      // The visible URL remains selectable when clipboard access is unavailable.
    }
  }

  return (
    <section className="panel log-panel" aria-labelledby="log-title">
      <div className="panel-heading"><h2 id="log-title"><Terminal size={17} /> {name} logs</h2></div>
      <div className="log-toolbar">
        <form onSubmit={searchLogs} role="search" className="filters">
          <label className="searchbox"><Search size={16} /><input key={keyword} name="q" aria-label="Search step logs" placeholder="Search step logs…" maxLength={120} defaultValue={keyword} /></label>
          <button className="button" type="submit">Search</button>
        </form>
        {keyword && !!lines?.length && (
          <div className="match-tools" role="group" aria-label="Matches on this page">
            <span aria-live="polite">{Math.min(match + 1, lines.length)} of {lines.length} on page</span>
            <button className="icon-button" type="button" aria-label="Previous match" onClick={() => moveMatch(-1)}><ChevronUp size={17} /></button>
            <button className="icon-button" type="button" aria-label="Next match" onClick={() => moveMatch(1)}><ChevronDown size={17} /></button>
          </div>
        )}
      </div>
      {shared && (
        <label className="share-row">
          {copied ? "Link copied" : "Log line link"}
          <input aria-label="Log line link" value={shared} readOnly onFocus={(event) => event.target.select()} />
        </label>
      )}
      {logs.isError && <ErrorState error={logs.error} retry={() => anchor ? update({ line: "" }) : void logs.refetch()} />}
      {logs.isPending && <p className="loading">Loading logs…</p>}
      {result && (
        <>
          {result.items.length ? (
            <div className="log-scroll" ref={viewport} tabIndex={0} aria-label="Log output">
              <ol>
                {result.items.map((line) => (
                  <li key={line.number} id={"line-" + line.number} className={selection === line.number ? "selected-line" : ""}>
                    <button className="line-button" title="Copy link to log line" type="button" aria-label={"Copy link to line " + line.number} onClick={() => void shareLine(line.number)}>
                      <span>{line.number}</span><Link2 size={13} />
                    </button>
                    <code><Highlights value={line.text} keyword={keyword} /></code>
                  </li>
                ))}
              </ol>
            </div>
          ) : <p className="loading">{keyword ? "No matching log lines." : "No logs on this page."}</p>}
          <Pager result={result} change={(next) => {
            setMatch(0);
            if (viewport.current) viewport.current.scrollTop = 0;
            update({ line: "", page: next === 1 ? "" : String(next) });
          }} />
        </>
      )}
    </section>
  );
}

function Highlights({ value, keyword }: { value: string; keyword: string }) {
  if (!keyword) return <>{value}</>;
  const lower = value.toLowerCase();
  const query = keyword.toLowerCase();
  const pieces: React.ReactNode[] = [];
  let start = 0;
  let match = lower.indexOf(query);
  while (match !== -1) {
    pieces.push(value.slice(start, match), <mark key={match}>{value.slice(match, match + query.length)}</mark>);
    start = match + query.length;
    match = lower.indexOf(query, start);
  }
  return <>{pieces}{value.slice(start)}</>;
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
