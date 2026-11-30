"use client";

import { useQuery } from "@tanstack/react-query";
import type { ArchivedReport } from "@/lib/analysis";
import { api } from "@/lib/api";

export function useArchivedReport(id: string) {
  return useQuery({
    queryKey: ["archived-report", id],
    queryFn: ({ signal }) => api<ArchivedReport>("analysis-history/" + encodeURIComponent(id) + "/", { signal }),
  });
}
