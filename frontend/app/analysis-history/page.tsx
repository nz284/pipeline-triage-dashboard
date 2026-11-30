import { Suspense } from "react";
import { AnalysisHistory } from "@/components/analysis-history";

export const metadata = { title: "Analysis history" };

export default function Page() {
  return <Suspense fallback={<p className="loading">Loading analysis history…</p>}><AnalysisHistory /></Suspense>;
}
