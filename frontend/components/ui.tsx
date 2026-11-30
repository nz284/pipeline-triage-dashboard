import { Check, CircleHelp, Clock3, Minus, X } from "lucide-react";
import type { BuildStatus, Page } from "@/lib/api";

const statusIcons = { passed: Check, failed: X, running: Clock3, skipped: Minus };

export function Status({ value }: { value: BuildStatus }) {
  const Icon = statusIcons[value];
  return <span className={"status " + value}><Icon size={13} aria-hidden />{value}</span>;
}

export function ErrorState({ error, retry }: { error: Error; retry: () => void }) {
  return (
    <div className="notice" role="alert">
      <CircleHelp size={20} /><div><strong>Couldn’t load this data</strong><p>{error.message}</p></div>
      <button className="button" type="button" onClick={retry}>Retry</button>
    </div>
  );
}

export function Pager({ result, change }: { result: Page<unknown>; change: (page: number) => void }) {
  const pages = Math.max(1, Math.ceil(result.total / result.page_size));
  return (
    <div className="pager">
      <span>{result.total.toLocaleString()} {result.total === 1 ? "result" : "results"} · Page {result.page} of {pages}</span>
      <div className="flex gap-2">
        <button type="button" className="button" disabled={result.page <= 1} onClick={() => change(result.page - 1)}>Previous</button>
        <button type="button" className="button" disabled={result.page >= pages} onClick={() => change(result.page + 1)}>Next</button>
      </div>
    </div>
  );
}
