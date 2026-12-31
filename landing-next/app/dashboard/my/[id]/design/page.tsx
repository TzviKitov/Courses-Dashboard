import { cleanFocus } from "@/lib/landing/focus";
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
import { bannerIsOnScene } from "@/lib/banner/scene-check";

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
    .select("id, owner_id, course, assets, theme")
    .eq("id", id)
    .maybeSingle();

  if (!landing || !(await userCanManageLanding(user, id, landing.owner_id))) {
    notFound();
  }

  const course = (landing.course ?? {}) as Json;
  const schedule = (course.schedule ?? {}) as Json;
  const assets = (landing.assets ?? {}) as Json;

  // Can the banner be redrawn on the saved picture (no new AI picture)? Only when the saved
  // background really is the text-free scene the banner was made on.
  let canRecompose = false;
  const bannerUrl = str(assets.bannerFullUrl);
  const backgroundUrl = str(assets.backgroundFullUrl);
  if (bannerUrl && backgroundUrl && bannerUrl !== backgroundUrl) {
    try {
      const [b, g] = await Promise.all(
        [bannerUrl, backgroundUrl].map(async (u) => {
          const res = await fetch(u);
          if (!res.ok) throw new Error("fetch failed");
          return Buffer.from(await res.arrayBuffer());
        })
      );
      canRecompose = await bannerIsOnScene(b, g);
    } catch {
      canRecompose = false;
    }
  }
  const rawLogos = Array.isArray(assets.bannerLogos) ? (assets.bannerLogos as Json[]) : [];
  const savedLogos = rawLogos
    .filter((l) => str(l.id) && str(l.name) && str(l.url))
    .map((l) => ({ id: str(l.id), name: str(l.name), url: str(l.url) }));
  const theme = (landing.theme ?? {}) as Json;

  const initial: DesignEditorCourse = {
    title: str(course.title),
    subtitle: str(course.subtitle),
    description: str(course.description),
    duration: str(course.duration),
    location: str(course.location),
    dates: str(schedule.dates),
    days: str(schedule.days),
    time: str(schedule.time),
    courseType: str(course.courseType),
    audienceCategory: str(course.audienceCategory),
    ageRange: str(course.ageRange),
    sector: str(course.sector),
    genderSeparation: str(course.genderSeparation),
    bannerUrl: str(assets.bannerFullUrl),
    backgroundUrl: str(assets.backgroundFullUrl),
    backgroundFocus: cleanFocus(assets.backgroundFocus),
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
      <DesignEditor
        landingId={id}
        initial={initial}
        canRecompose={canRecompose}
        savedLogos={savedLogos}
        savedFontName={str(theme.fontFamily)}
      />
    </DashboardShell>
  );
}
