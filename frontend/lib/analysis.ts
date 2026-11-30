export type Evidence = {
  id: string;
  kind: string;
  location: string;
  data: unknown;
  step_id?: number;
  line?: number;
};

export type Report = {
  category: string;
  certainty: string;
  summary: string;
  evidenceIds: string[];
  recommendations: string[];
};

export type Analysis = {
  mode: "demo" | "agent" | "unavailable";
  status: "NOT_STARTED" | "PENDING" | "RUNNING" | "COMPLETED" | "FAILED";
  detail?: string;
  archive_id?: string;
  archive_available?: boolean;
  report?: Report | null;
  evidence?: Evidence[];
  error_code?: string | null;
};

export type Feedback = {
  verdict: "helpful" | "needs_review";
  note: string;
  updated_at: string;
};

export type ArchivedReport = {
  id: string;
  build_id: number;
  build_title: string;
  repository: string;
  branch: string;
  github_run_url: string | null;
  stored_at: string;
  analysis: Analysis & { mode: "demo" | "agent"; report: Report; status: "COMPLETED" };
  feedback: Feedback | null;
};
