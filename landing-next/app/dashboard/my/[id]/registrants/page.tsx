import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { DashboardShell } from "@/components/dashboard";
import { assertPageAccess } from "@/lib/auth/guards";
import { getCurrentUser } from "@/lib/supabase/ssr";
import { getSupabaseAdmin, isSupabaseDbEnabled } from "@/lib/supabase/server";
import { userCanManageLanding } from "@/lib/auth/admin";
import { REGISTRATION_SELECT, REGISTRATION_SELECT_WITH_NOTES } from "@/lib/followups/access";
import { viewerCanSeeSensitiveNotes } from "@/lib/security/sensitive-notes";
import { CourseEditTabs } from "@/components/dashboard/CourseEditTabs";
import { OverviewTable } from "@/components/followups/OverviewTable";
import { loadFollowup } from "@/lib/followups/store";
import type {
  RegistrationAttachmentRow,
  RegistrationRow,
} from "@/lib/supabase/types";
import { formatSlot } from "@/lib/landings/interview-time";
import { cleanQuestions } from "@/lib/landings/custom-questions";
import { canSeeInterviewAnswers } from "@/lib/landings/interview-auth";
import { interviewColumns, loadInterviewExport } from "@/lib/landings/interview-export";
import { RegistrantsTable } from "./RegistrantsTable";

export const dynamic = "force-dynamic";

export default async function RegistrantsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  if (!isSupabaseDbEnabled()) {
    return (
      <DashboardShell title="נרשמים">
        <p className="text-sm" style={{ color: "var(--brand-text-muted)" }}>
          נדרש USE_SUPABASE_DB=true.
        </p>
      </DashboardShell>
    );
  }

  const pathname =
    (await headers()).get("x-pathname") ?? `/dashboard/my/${id}/registrants`;
  await assertPageAccess(pathname);

  const user = await getCurrentUser();
  if (!user) return null;

  const admin = getSupabaseAdmin();
  const landingPreview = await admin
    .from("landings")
    .select("id, owner_id, course, form, start_date, end_date")
    .eq("id", id)
    .maybeSingle();

  const landing = landingPreview.data;
  if (
    !landing ||
    !(await userCanManageLanding(user, id, landing.owner_id))
  ) {
    notFound();
  }

  const canNotes = await viewerCanSeeSensitiveNotes(user, id, landing.owner_id);

  // Interview time of each registrant, from the interview calendar (empty if there is none).
  const interviews: Record<string, string> = {};
  const { data: slotRows } = await admin
    .from("interview_slots")
    .select("registration_id, starts_at")
    .eq("landing_id", id)
    .not("registration_id", "is", null);
  for (const row of slotRows ?? []) {
    interviews[row.registration_id as string] = formatSlot(row.starts_at as string);
  }

  // The same interview columns the Excel file gets (answers and notes only for who may see them).
  const interview = interviewColumns(await loadInterviewExport(id), await canSeeInterviewAnswers(user, id, landing.owner_id));

  const [regsResult, attachmentsResult] = await Promise.all([
    admin
      .from("registrations")
      .select(canNotes ? REGISTRATION_SELECT_WITH_NOTES : REGISTRATION_SELECT)
      .eq("landing_id", id)
      .order("created_at", { ascending: false }),
    admin
      .from("registration_attachments")
      .select(
        "id, registration_id, landing_id, file_name, mime_type, size_bytes, created_at, created_by"
      )
      .eq("landing_id", id),
  ]);

  const followup = await loadFollowup(user, id);

  return (
    <DashboardShell title="נרשמים למענה">
      <CourseEditTabs landingId={id} active="registrants" />
      <div className="mb-6"><OverviewTable landingId={id} people={followup.people} /></div>
      <RegistrantsTable
        landingId={id}
        questions={cleanQuestions((landing.form as { customQuestions?: unknown } | null)?.customQuestions)}
        interviews={interviews}
        interviewHeader={interview.header}
        interviewRows={Object.fromEntries(((regsResult.data ?? []) as unknown as RegistrationRow[]).map((r) => [r.id, interview.row(r.id)]))}
        interviewCards={(landing.form as { requiresInterview?: boolean } | null)?.requiresInterview === true}
        title={(landing.course as { title?: string })?.title ?? ""}
        items={(regsResult.data ?? []) as unknown as RegistrationRow[]}
        attachments={(attachmentsResult.data ?? []) as unknown as RegistrationAttachmentRow[]}
        canViewNotes={canNotes}
      />
    </DashboardShell>
  );
}
