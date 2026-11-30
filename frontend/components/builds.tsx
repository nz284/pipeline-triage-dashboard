"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Check, Clock3, GitBranch, Layers3, Search, X } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent } from "react";
import { api, Build, displayDate, duration, Overview, Page, positive } from "@/lib/api";
import { ErrorState, Pager, Status } from "./ui";
import { SaveFilterButton } from "./workspace-controls";

const tabs = [["", "All runs"], ["failed", "Failed"], ["passed", "Passed"], ["running", "Running"]];
const metrics = [
  { name: "Total runs", key: "total", Icon: Layers3, tone: "purple" },
  { name: "Passed", key: "passed", Icon: Check, tone: "green" },
  { name: "Failed", key: "failed", Icon: X, tone: "red" },
  { name: "Running", key: "running", Icon: Clock3, tone: "blue" },
] as const;

export function Builds() {
  const router = useRouter();
  const search = useSearchParams();
  const status = search.get("status") ?? "";
  const branch = search.get("branch") ?? "";
  const keyword = search.get("q") ?? "";
  const page = positive(search.get("page"), 100000) ?? 1;

  function update(values: Record<string, string>) {
    const params = new URLSearchParams(search.toString());
    Object.entries(values).forEach(([key, value]) => value ? params.set(key, value) : params.delete(key));
    router.push("/" + (params.size ? "?" + params.toString() : ""), { scroll: false });
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get("q") ?? "").trim();
    update({ q: value, page: "" });
  }

  const query = new URLSearchParams({ page: String(page) });
  if (status) query.set("status", status);
  if (branch) query.set("branch", branch);
  if (keyword) query.set("q", keyword);
  const savedCriteria = new URLSearchParams(query);
  savedCriteria.delete("page");
  const overview = useQuery({
    queryKey: ["overview"], queryFn: ({ signal }) => api<Overview>("overview/", { signal }),
    refetchInterval: ({ state }) => state.data?.running ? 5000 : false,
  });
  const builds = useQuery({
    queryKey: ["builds", query.toString()],
    queryFn: ({ signal }) => api<Page<Build>>("builds/?" + query, { signal }),
    refetchInterval: ({ state }) => state.data?.items.some((build) => build.status === "running") ? 5000 : false,
  });
  const result = builds.data;

  return (
    <>
      <div className="page-heading">
        <div><h1>Pipeline runs</h1><p>Review build results and investigate failures.</p></div>
        <span className="environment"><span /> Demo workspace</span>
      </div>
      {overview.isError ? <ErrorState error={overview.error} retry={() => void overview.refetch()} /> : (
        <section className="metric-grid" aria-label="Build overview">
          {metrics.map(({ name, key, Icon, tone }) => (
            <div className="metric" key={key}>
              <div className={"metric-icon " + tone}><Icon size={18} /></div>
              <div><div className="metric-label">{name}</div><strong>{overview.data?.[key] ?? "—"}</strong></div>
            </div>
          ))}
        </section>
      )}
      <section className="panel" aria-labelledby="build-list">
        <div className="panel-heading"><h2 id="build-list">Build history</h2></div>
        <div className="toolbar">
          <div className="tabs" aria-label="Run status">
            {tabs.map(([value, label]) => (
              <button key={value} aria-pressed={status === value} onClick={() => update({ status: value, page: "" })}>{label}</button>
            ))}
          </div>
          <div className="filters">
            <form onSubmit={submitSearch} role="search">
              <label className="searchbox"><Search size={16} /><input key={keyword} name="q" aria-label="Search builds" placeholder="Search builds…" maxLength={120} defaultValue={keyword} /></label>
            </form>
            <label className="select-wrap"><GitBranch size={15} /><select aria-label="Branch" value={branch} onChange={(event) => update({ branch: event.target.value, page: "" })}>
              <option value="">All branches</option>
              {branch && !overview.data?.branches.includes(branch) && <option value={branch}>{branch}</option>}
              {overview.data?.branches.map((item) => <option key={item}>{item}</option>)}
            </select></label>
            <SaveFilterButton area="builds" query={savedCriteria.toString()} />
          </div>
        </div>
        {builds.isPending && <p className="loading" role="status">Loading builds…</p>}
        {builds.isError && <ErrorState error={builds.error} retry={() => void builds.refetch()} />}
        {result && (
          <>
            {result.items.length ? (
              <div className="table-scroll"><table>
                <thead><tr><th scope="col">Workflow / run</th><th scope="col">Status</th><th scope="col">Branch</th><th scope="col">Duration</th><th scope="col">Started</th><th scope="col"><span className="sr-only">Open run</span></th></tr></thead>
                <tbody>{result.items.map((build) => (
                  <tr key={build.id}>
                    <td><Link className="run-title" href={"/builds/" + build.id}>{build.title}</Link><div className="run-meta">{build.workflow} · #{build.id} · {build.author}</div></td>
                    <td><Status value={build.status} /></td>
                    <td><span className="branch"><GitBranch size={13} />{build.branch}</span></td>
                    <td className="tabular-nums">{duration(build.duration_seconds)}</td>
                    <td><time dateTime={build.started_at}>{displayDate(build.started_at)}</time></td>
                    <td><Link href={"/builds/" + build.id} className="open-run" aria-label={"Open run " + build.id}><ArrowUpRight size={17} /></Link></td>
                  </tr>
                ))}</tbody>
              </table></div>
            ) : <p className="loading">No builds match this page or filter.</p>}
            <Pager result={result} change={(next) => update({ page: next === 1 ? "" : String(next) })} />
          </>
        )}
      </section>
    </>
  );
}
