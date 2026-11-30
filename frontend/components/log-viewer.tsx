"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, Link2, Search, Terminal } from "lucide-react";
import { type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from "react";
import { api, type LogLine, type Page } from "@/lib/api";
import { ErrorState, Pager } from "./ui";

const levels = ["error", "warn", "info", "other"] as const;
type LogLevel = typeof levels[number] | "";

export function logLevel(value: string | null): LogLevel {
  return levels.find((level) => level === value) ?? "";
}

function classify(value: string): LogLevel {
  const prefix = value.trimStart().match(/^\[?(ERROR|FAIL|FATAL|WARN(?:ING)?|INFO|PASS|DEBUG)\b/i)?.[1]?.toLowerCase();
  if (prefix === "error" || prefix === "fail" || prefix === "fatal") return "error";
  if (prefix === "warn" || prefix === "warning") return "warn";
  if (prefix === "info" || prefix === "pass") return "info";
  return "other";
}

type Props = {
  buildId: number;
  stepId: number;
  name: string;
  running: boolean;
  page: number;
  anchor?: number;
  keyword: string;
  level: LogLevel;
  wrap: boolean;
  update: (values: Record<string, string>) => void;
  lineUrl: (number: number) => string;
};

export function LogViewer({ buildId, stepId, name, running, page, anchor, keyword, level, wrap, update, lineUrl }: Props) {
  const [matchNumber, setMatchNumber] = useState<number>();
  const [shared, setShared] = useState("");
  const [copied, setCopied] = useState(false);
  const viewport = useRef<HTMLDivElement>(null);
  const params = new URLSearchParams({ page: String(page) });
  if (anchor !== undefined) params.set("line", String(anchor));
  else if (keyword) params.set("q", keyword);
  const logs = useQuery({
    queryKey: ["logs", buildId, stepId, params.toString()],
    queryFn: ({ signal }) => api<Page<LogLine>>("builds/" + buildId + "/steps/" + stepId + "/logs/?" + params, { signal }),
    refetchInterval: running && !anchor ? 5000 : false,
  });
  const result = logs.data;
  const lines = result?.items.filter((line) => line.number === anchor || !level || classify(line.text) === level) ?? [];
  const matchIndex = Math.max(0, lines.findIndex((line) => line.number === matchNumber));
  const searching = !!keyword && anchor === undefined;
  const selection = anchor ?? (searching ? lines[matchIndex]?.number : undefined);

  useEffect(() => {
    if (!selection || !result) return;
    const container = viewport.current;
    const row = container?.querySelector<HTMLElement>("#line-" + selection);
    if (row && container) container.scrollTop = Math.max(0, row.offsetTop - container.clientHeight / 3);
  }, [result, selection, wrap]);

  function searchLogs(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMatchNumber(undefined);
    update({ q: String(new FormData(event.currentTarget).get("q") ?? "").trim(), page: "", line: "" });
  }

  function moveMatch(direction: number) {
    if (lines.length) setMatchNumber(lines[(matchIndex + direction + lines.length) % lines.length].number);
  }

  function matchShortcut(event: KeyboardEvent<HTMLDivElement>) {
    if (event.currentTarget !== event.target || !searching || !lines.length || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === "n" || event.key === "p") {
      event.preventDefault();
      moveMatch(event.key === "n" ? 1 : -1);
    }
  }

  async function shareLine(number: number) {
    const absolute = new URL(lineUrl(number), window.location.origin).toString();
    setShared(absolute);
    setCopied(false);
    try {
      await navigator.clipboard.writeText(absolute);
      setCopied(true);
    } catch {
      // Leave the URL visible for manual copying.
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
        <div className="filters">
          <label className="select-wrap">
            <span className="sr-only">Log level on this page</span>
            <select value={level} onChange={(event) => { setMatchNumber(undefined); update({ level: event.target.value }); }}>
              <option value="">All levels on this page</option>
              <option value="error">Errors only</option>
              <option value="warn">Warnings only</option>
              <option value="info">Info only</option>
              <option value="other">Other only</option>
            </select>
          </label>
          <button className="button" type="button" aria-pressed={wrap} onClick={() => update({ wrap: wrap ? "" : "1" })}>Wrap lines</button>
        </div>
        {searching && !!lines.length && (
          <div className="match-tools" role="group" aria-label="Matches on this page">
            <span aria-live="polite">Match {matchIndex + 1} of {lines.length} on page</span>
            <button className="icon-button" type="button" aria-label="Previous match" onClick={() => moveMatch(-1)}><ChevronUp size={17} /></button>
            <button className="icon-button" type="button" aria-label="Next match" onClick={() => moveMatch(1)}><ChevronDown size={17} /></button>
            <span className="shortcut-hint" id="log-shortcuts"><kbd>p</kbd> / <kbd>n</kbd> in log output</span>
          </div>
        )}
      </div>
      {anchor && (
        <div className="log-context">
          <span>Source page for line {anchor}{level ? " · pinned through the level filter" : ""}.</span>
          <button type="button" className="button" onClick={() => update({ line: "" })}>{keyword ? "Return to search" : "Clear line focus"}</button>
        </div>
      )}
      {shared && (
        <label className="share-row">
          {copied ? "Link copied" : "Log line link"}
          <input aria-label="Log line link" value={shared} readOnly onFocus={(event) => event.target.select()} />
        </label>
      )}
      {logs.isError && <ErrorState error={logs.error} retry={() => anchor ? update({ line: "" }) : void logs.refetch()} />}
      {logs.isPending && <p className="loading" role="status">Loading logs…</p>}
      {result && (
        <>
          {!!level && <p className="log-filter-summary">Showing {lines.length} of {result.items.length} loaded lines.</p>}
          {lines.length ? (
            <div className={"log-scroll" + (wrap ? " wrap-logs" : "")} ref={viewport} tabIndex={0}
              aria-label="Log output" role="region" aria-describedby={searching ? "log-shortcuts" : undefined}
              onKeyDown={matchShortcut}>
              <ol>
                {lines.map((line) => (
                  <li key={line.number} id={"line-" + line.number} className={selection === line.number ? "selected-line" : ""}>
                    <button className="line-button" title="Copy link to log line" type="button" aria-label={"Copy link to line " + line.number} onClick={() => void shareLine(line.number)}>
                      <span>{line.number}</span><Link2 size={13} />
                    </button>
                    <code><Highlights value={line.text} keyword={keyword} /></code>
                  </li>
                ))}
              </ol>
            </div>
          ) : <p className="loading">{level ? "No lines at this level on the current page." : keyword ? "No matching log lines." : "No logs on this page."}</p>}
          <Pager result={result} change={(next) => {
            setMatchNumber(undefined);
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

