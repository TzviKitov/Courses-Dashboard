import { redirect } from "next/navigation";

/** Interviews live in the first tab of the acceptance screen; old links and mails still work. */
export default async function InterviewsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ reg?: string }>;
}) {
  const { id } = await params;
  const { reg } = await searchParams;
  redirect(`/dashboard/my/${encodeURIComponent(id)}/followup?tab=accept${reg ? `&reg=${encodeURIComponent(reg)}` : ""}`);
}
