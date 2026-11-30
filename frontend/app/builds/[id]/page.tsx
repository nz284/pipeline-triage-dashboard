import { Suspense } from "react";
import { RunDetail } from "@/components/run-detail";

export const metadata = { title: "Build details" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Suspense fallback={<p className="loading">Loading build…</p>}><RunDetail id={id} /></Suspense>;
}
