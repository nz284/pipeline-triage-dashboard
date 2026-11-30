import { ArchivedAnalysis } from "@/components/archived-analysis";

export const metadata = { title: "Archived diagnosis" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ArchivedAnalysis id={id} />;
}
