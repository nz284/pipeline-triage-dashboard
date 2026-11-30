export type BuildStatus = "passed" | "failed" | "running" | "skipped";
export type TriageStatus = "open" | "investigating" | "resolved";

export type Build = {
  id: number;
  workflow: string;
  title: string;
  repository: string;
  branch: string;
  commit_sha: string;
  author: string;
  status: BuildStatus;
  triage_status: TriageStatus;
  started_at: string;
  duration_seconds: number | null;
};

export type Step = {
  id: number;
  name: string;
  position: number;
  status: BuildStatus;
  duration_seconds: number | null;
};

export type BuildDetail = Build & { steps: Step[]; github_run_url: string | null };
export type Overview = { total: number; passed: number; failed: number; running: number; branches: string[] };
export type Page<T> = { items: T[]; page: number; page_size: number; total: number };
export type LogLine = { number: number; text: string };
export type Note = { id: number; body: string; created_at: string };

export class ApiError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch("/api/" + path, init);
  if (!response.ok) {
    const problem = await response.json().catch(() => null);
    const message = typeof problem?.detail === "string" ? problem.detail : "Request failed. Please try again.";
    throw new ApiError(response.status, message);
  }
  return response.json() as Promise<T>;
}

export function duration(seconds: number | null) {
  if (seconds === null) return "—";
  const minutes = Math.floor(seconds / 60);
  return minutes ? minutes + "m " + (seconds % 60) + "s" : seconds + "s";
}

const dateFormatter = new Intl.DateTimeFormat("en", {
  month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "UTC",
});

export function displayDate(value: string) {
  return dateFormatter.format(new Date(value)) + " UTC";
}

export function positive(value: string | null, maximum: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 && parsed <= maximum ? parsed : undefined;
}

export function logSharePath(buildId: number, stepId: number, line: number) {
  const params = new URLSearchParams({ step: String(stepId), line: String(line) });
  return "/builds/" + buildId + "?" + params + "#log-title";
}
