import { Suspense } from "react";
import { Builds } from "@/components/builds";

export default function Page() {
  return <Suspense fallback={<p className="loading">Loading builds…</p>}><Builds /></Suspense>;
}
