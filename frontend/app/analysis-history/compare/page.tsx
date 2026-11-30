import { Suspense } from "react";
import { CompareReports } from "@/components/compare-reports";

export const metadata = { title: "Compare reports" };

export default function Page() {
  return <Suspense fallback={<p className="loading">Loading comparison…</p>}><CompareReports /></Suspense>;
}
