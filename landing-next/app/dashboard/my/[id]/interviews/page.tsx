import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { DashboardShell } from "@/components/dashboard";
import { CourseEditTabs } from "@/components/dashboard/CourseEditTabs";
import { InterviewCalendarEditor } from "@/components/dashboard/InterviewCalendarEditor";
import { userCanManageLanding } from "@/lib/auth/admin";
import { assertPageAccess } from "@/lib/auth/guards";
import { getCurrentUser } from "@/lib/supabase/ssr";
import { getSupabaseAdmin, isSupabaseDbEnabled } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function InterviewsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  if (!isSupabaseDbEnabled()) {
    return (
      <DashboardShell title="ראיונות">
        <p className="text-sm" style={{ color: "var(--brand-text-muted)" }}>נדרש USE_SUPABASE_DB=true.</p>
      </DashboardShell>
    );
  }

  const pathname = (await headers()).get("x-pathname") ?? `/dashboard/my/${id}/interviews`;
  await assertPageAccess(pathname);

  const user = await getCurrentUser();
  if (!user) return null;

  const { data: landing } = await getSupabaseAdmin().from("landings").select("id, owner_id, course").eq("id", id).maybeSingle();
  if (!landing || !(await userCanManageLanding(user, id, landing.owner_id))) notFound();

  const title = (landing.course as { title?: string } | null)?.title || "ללא כותרת";

  return (
    <DashboardShell title={`ראיונות: ${title}`} subtitle="פותחים ימים ושעות, והנרשמים בוחרים מועד פנוי ביומן.">
      <CourseEditTabs landingId={id} active="interviews" />
      <InterviewCalendarEditor landingId={id} />
    </DashboardShell>
  );
}
