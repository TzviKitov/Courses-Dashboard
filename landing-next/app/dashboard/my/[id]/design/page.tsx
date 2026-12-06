import { headers } from "next/headers";
import { notFound } from "next/navigation";
import Link from "next/link";
import { DashboardShell } from "@/components/dashboard";
import { assertPageAccess } from "@/lib/auth/guards";
import { getCurrentUser } from "@/lib/supabase/ssr";
import { getSupabaseAdmin, isSupabaseDbEnabled } from "@/lib/supabase/server";
import { userCanManageLanding } from "@/lib/auth/admin";
import { DesignEditor, type DesignEditorCourse } from "./DesignEditor";
import { CourseEditTabs } from "@/components/dashboard/CourseEditTabs";

export const dynamic = "force-dynamic";

type Json = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v : "");

export default async function EditDesignPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  if (!isSupabaseDbEnabled()) {
    return (
      <DashboardShell title="עיצוב המענה">
        <p className="text-sm" style={{ color: "var(--brand-text-muted)" }}>
          נדרש USE_SUPABASE_DB=true.
        </p>
      </DashboardShell>
    );
  }

  await assertPageAccess(
    (await headers()).get("x-pathname") ?? `/dashboard/my/${id}/design`
  );
  const user = await getCurrentUser();
  if (!user) return null;

  const { data: landing } = await getSupabaseAdmin()
    .from("landings")
    .select("id, owner_id, course, assets")
    .eq("id", id)
    .maybeSingle();

  if (!landing || !(await userCanManageLanding(user, id, landing.owner_id))) {
    notFound();
  }

  const course = (landing.course ?? {}) as Json;
  const schedule = (course.schedule ?? {}) as Json;
  const assets = (landing.assets ?? {}) as Json;

  const initial: DesignEditorCourse = {
    title: str(course.title),
    subtitle: str(course.subtitle),
    description: str(course.description),
    duration: str(course.duration),
    location: str(course.location),
    dates: str(schedule.dates),
    days: str(schedule.days),
    time: str(schedule.time),
    bannerUrl: str(assets.bannerFullUrl),
    backgroundUrl: str(assets.backgroundFullUrl),
  };

  return (
    <DashboardShell
      title={`עיצוב המענה: ${initial.title || "ללא כותרת"}`}
      actions={
        <Link
          href={`/dashboard/my/${id}`}
          className="px-3 py-2 text-xs font-medium rounded-md border hover-nudge"
          style={{
            borderColor: "var(--brand-border)",
            color: "var(--brand-text-muted)",
          }}
        >
          חזרה לניהול
        </Link>
      }
    >
      <CourseEditTabs landingId={id} active="design" />
      <DesignEditor landingId={id} initial={initial} />
    </DashboardShell>
  );
}
