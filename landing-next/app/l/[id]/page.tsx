import { notFound } from "next/navigation";
import { Hero, CourseDetails, LandingRegistration } from "@/components/landing";
import { LandingViewTracker } from "@/components/landing/LandingViewTracker";
import type { LandingPageData } from "@/types/landing";
import { buildGoogleFontUrl, getFontByName, resolveFontFamily } from "@/constants/fonts";
import {
  getAccessibleHoverColor,
  getContrastColor,
  normalizeHex,
} from "@/lib/colors";
import { getLandingById } from "@/lib/landings/get-landing";
import { getRegistrationState } from "@/lib/landings/availability";
import { getCurrentUser } from "@/lib/supabase/ssr";
import { getSupabaseAdmin, isSupabaseDbEnabled } from "@/lib/supabase/server";
import { isPendingInstructor, userCanManageLanding } from "@/lib/auth/admin";
import { getUserRole } from "@/lib/auth/types";
import { LanguageSwitch } from "@/components/ui/LanguageSwitch";
import { tr } from "@/lib/i18n";
import { getLang } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

/** The guide who owns the course (or a co-guide, or an admin) gets edit links on the page. */
async function viewerCanManage(id: string): Promise<boolean> {
  if (!isSupabaseDbEnabled()) return false;
  try {
    const user = await getCurrentUser();
    if (!user) return false;
    const { data } = await getSupabaseAdmin().from("landings").select("owner_id").eq("id", id).maybeSingle();
    return data ? await userCanManageLanding(user, id, data.owner_id) : false;
  } catch {
    return false;
  }
}

/** Signed-in guides and admins (approved), who may see contact details that are hidden from the public. */
async function isStaffViewer(): Promise<boolean> {
  try {
    const user = await getCurrentUser();
    if (!user) return false;
    const role = getUserRole(user);
    return (role === "admin" || role === "instructor") && !isPendingInstructor(user);
  } catch {
    return false;
  }
}

async function getLandingData(id: string): Promise<LandingPageData | null> {
  return getLandingById(id);
}

// Generate metadata for SEO
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await getLandingData(id);

  if (!data) {
    return { title: tr(await getLang(), "landing.notFound") };
  }

  const lang = await getLang();
  return {
    // Hebrew keeps the layout's title template; Arabic carries the Arabic site name
    title:
      lang === "ar"
        ? { absolute: `${data.course.title} | ${tr(lang, "site.name")} | ${tr(lang, "site.owner")}` }
        : data.course.title,
    description: data.course.description,
  };
}

export default async function LandingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const data = await getLandingData(id);
  const lang = await getLang();

  if (!data) {
    notFound();
  }

  const manageable = await viewerCanManage(id);
  const viewerIsStaff = await isStaffViewer();

  // Get font family from theme, default to Heebo
  const storedFont = data.theme?.fontFamily || "Heebo";
  const cssFontFamily = resolveFontFamily(storedFont);
  const catalogFont = getFontByName(storedFont);
  const fontUrl =
    catalogFont?.source === "google" || (!catalogFont && !storedFont.includes(","))
      ? buildGoogleFontUrl(catalogFont?.name || storedFont)
      : "";

  // Get theme colors (extracted from banner or defaults)
  const primaryColor = normalizeHex(data.theme?.primary, "#13ecda");
  const accentColor = normalizeHex(data.theme?.accent, "#1a1a2e");
  const primaryContrast = getContrastColor(primaryColor);
  const primaryHover = getAccessibleHoverColor(
    primaryColor,
    primaryContrast
  );
  const primaryHoverContrast = getContrastColor(primaryHover);

  return (
    <>
      <LandingViewTracker landingId={id} />
      {fontUrl ? (
        <link href={fontUrl} rel="stylesheet" />
      ) : null}

      {/* Inject theme colors as CSS custom properties */}
      <style
        dangerouslySetInnerHTML={{
          __html: `
            :root {
              --primary: ${primaryColor};
              --primary-hover: ${primaryHover};
              --primary-contrast: ${primaryContrast};
              --primary-hover-contrast: ${primaryHoverContrast};
              --accent: ${accentColor};
            }
          `,
        }}
      />

      {/* Apply font to entire landing page */}
      <div data-surface="public" className="pb-24 lg:pb-0">
        {manageable && (
          <nav
            aria-label="עריכה"
            className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 px-4 py-2 text-sm font-semibold"
            style={{ background: "var(--color-primary, #00739A)", color: "var(--color-on-primary, #fff)" }}
          >
            <span>מצב עריכה:</span>
            <a className="underline" href={`/dashboard/my/${id}/edit`}>עריכת המענה והדף</a>
            <a className="underline" href={`/dashboard/my/${id}/design`}>עיצוב ותמונות</a>
            <a className="underline" href={`/dashboard/my/${id}`}>ניהול</a>
            <a className="underline" href={`/dashboard/my/${id}/registrants`}>נרשמים</a>
          </nav>
        )}
        <div style={{ fontFamily: `${cssFontFamily}, sans-serif` }}>
          <Hero
            title={data.course.title}
            description={data.course.description}
            backgroundUrl={data.assets.backgroundUrl}
            focus={data.assets.backgroundFocus}
            lang={lang}
          />
        </div>

        <div className="max-w-6xl mx-auto px-4 pt-4 flex items-center justify-between gap-3">
          <LanguageSwitch lang={lang} />
          <a
            href="/dashboard"
            className="ms-auto inline-flex items-center gap-1.5 text-sm font-medium min-h-11"
            style={{ color: "var(--color-text-muted)" }}
          >
            <span className="material-symbols-rounded" aria-hidden style={{ fontSize: 20 }}>
              arrow_forward
            </span>
            {tr(lang, "landing.backToGallery")}
          </a>
        </div>

        <main className="max-w-6xl mx-auto px-4 py-12" style={{ fontFamily: `${cssFontFamily}, sans-serif` }}>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Course Info (2/3) */}
            <CourseDetails
              course={data.course}
              partnerLogos={data.assets.partnerLogos}
              lang={lang}
              viewerIsStaff={viewerIsStaff}
            />

            <LandingRegistration
              landingId={data.id}
              form={data.form}
              courseType={data.course.courseType}
              state={getRegistrationState({
                startDate: data.course.schedule?.startDate,
                endDate: data.course.schedule?.endDate,
                courseType: data.course.courseType,
              })}
            />
          </div>
        </main>

        {/* Footer */}
        <footer className="py-8 mt-16 border-t" style={{ borderColor: "var(--color-border)", background: "var(--color-surface)", color: "var(--color-text-muted)" }}>
          <div className="max-w-6xl mx-auto px-4 text-center space-y-2">
            <p className="text-sm">{tr(lang, "site.createdWith", { site: tr(lang, "site.name") })}</p>
            <p className="text-sm">
              <a href="/privacy" className="underline">{tr(lang, "footer.privacy")}</a>
              {" · "}
              <a href="/terms" className="underline">{tr(lang, "footer.terms")}</a>
              {" · "}
              <a href="/rights" className="underline">{tr(lang, "footer.rights")}</a>
              {" · "}
              <a href="/accessibility" className="underline">{tr(lang, "footer.accessibility")}</a>
            </p>
          </div>
        </footer>
      </div>
    </>
  );
}
