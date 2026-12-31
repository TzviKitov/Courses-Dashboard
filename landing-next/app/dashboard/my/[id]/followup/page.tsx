import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { DashboardShell } from "@/components/dashboard";
import { CourseEditTabs } from "@/components/dashboard/CourseEditTabs";
import { FollowupBoard } from "@/components/followups/FollowupBoard";
import { assertPageAccess } from "@/lib/auth/guards";
import { userCanManageLanding } from "@/lib/auth/admin";
import { STAGES, type Stage } from "@/lib/followups/model";
import { loadFollowup } from "@/lib/followups/store";
import { ATTACHMENT_LIST_SELECT } from "@/lib/security/sensitive-notes";
import { getSupabaseAdmin, isSupabaseDbEnabled } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/supabase/ssr";

export const dynamic = "force-dynamic";

export default async function FollowupPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; reg?: string }>;
}) {
  const { id } = await params;
  const { tab, reg } = await searchParams;
  if (!isSupabaseDbEnabled()) notFound();

  await assertPageAccess((await headers()).get("x-pathname") ?? `/dashboard/my/${id}/followup`);
  const user = await getCurrentUser();
  if (!user) return null;

  const admin = getSupabaseAdmin();
  const { data: landing } = await admin.from("landings").select("id, owner_id, course, form").eq("id", id).maybeSingle();
  if (!landing || !(await userCanManageLanding(user, id, landing.owner_id))) notFound();

  const [state, { data: files }] = await Promise.all([
    loadFollowup(user, id),
    admin.from("registration_attachments").select(ATTACHMENT_LIST_SELECT).eq("landing_id", id),
  ]);
  const course = (landing.course ?? {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" ? v : "");

  return (
    <DashboardShell title={`קבלה, סיום ומעקב: ${str(course.title)}`}>
      <CourseEditTabs landingId={id} active="followup" />
      <FollowupBoard
        landingId={id}
        header={{
          title: str(course.title),
          areas: Array.isArray(course.programAreas) ? course.programAreas.join(", ") : "",
          provider: str(course.organization),
          contact: str(course.instructorName),
          phone: str(course.contactPhone),
          email: str(course.contactEmail),
        }}
        initial={state}
        files={(files ?? []) as unknown as { id: string; registration_id: string; file_name: string }[]}
        initialStage={STAGES.includes(tab as Stage) ? (tab as Stage) : "accept"}
        initialPerson={reg && state.people.some((p) => p.id === reg) ? reg : null}
        interviews={(landing.form as { requiresInterview?: boolean } | null)?.requiresInterview === true}
      />
    </DashboardShell>
  );
}
