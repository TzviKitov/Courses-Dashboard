import { cleanFocus } from "@/lib/landing/focus";
import { getFontByName } from "../../constants/fonts";
import { sceneSignature } from "../course/scene-signature";
import {
  defaultCourseData,
  normalizeDesignPreferences,
  type CourseData,
} from "../../types/course";
import { cleanQuestions } from "./custom-questions";
import { resolveIsPublic } from "./visibility";

/** The landing row columns "open again" reads. */
export interface ReopenSource {
  id: string;
  course: Record<string, unknown> | null;
  assets: Record<string, unknown> | null;
  theme: Record<string, unknown> | null;
  form: Record<string, unknown> | null;
  price: number | null;
  is_public: boolean;
}

/** The create wizard's draft, with a note of which activity it was copied from. */
export type ReopenDraft = CourseData & { reopened_from: string };

const str = (v: unknown): string => (typeof v === "string" ? v : "");

type Logo = { id: string; name: string; url: string };
const logoList = (v: unknown): Logo[] =>
  Array.isArray(v) ? (v as Logo[]).filter((l) => l && l.id && l.name && l.url) : [];

/**
 * A new draft with everything from an earlier activity except what belongs to that round:
 * the dates, the banner (its text shows the old dates), registrants and the co-guide.
 * The text-free picture behind the banner is kept, so the banner can be drawn again on it.
 */
export function draftFromLanding(row: ReopenSource): ReopenDraft {
  const course = row.course ?? {};
  const assets = row.assets ?? {};
  const theme = row.theme ?? {};
  const form = row.form ?? {};
  const schedule = (course.schedule ?? {}) as Record<string, unknown>;

  const prefs = normalizeDesignPreferences(
    (assets.design as Record<string, unknown> | undefined) ?? defaultCourseData.design_preferences
  );
  const font = getFontByName(str(theme.fontFamily));
  if (font && !assets.design) {
    prefs.fonts = { ...prefs.fonts, banner_font_id: font.id, landing_font_id: font.id };
  }

  const banner = str(assets.bannerFullUrl);
  const background = str(assets.backgroundFullUrl);
  // The background is reusable when it is a separate, AI-made, text-free picture. An uploaded
  // flyer used as both has the old dates written on it, so it is not carried over.
  const reusable = Boolean(background) && background !== banner;

  const partnerLogos = logoList(assets.partnerLogos);
  const logos = logoList(assets.bannerLogos).length ? logoList(assets.bannerLogos) : partnerLogos;

  const audience = str(course.audienceCategory);
  const hidden = !row.is_public && resolveIsPublic({ hidden: false, audienceCategory: audience });

  return {
    reopened_from: row.id,
    course_details: {
      ...defaultCourseData.course_details,
      title: str(course.title),
      subtitle: str(course.subtitle),
      description: str(course.description),
      target_audience: str(course.targetAudience),
      audience_category: audience as CourseData["course_details"]["audience_category"],
      duration: str(course.duration),
      program_areas: Array.isArray(course.programAreas) ? (course.programAreas as string[]) : [],
      schedule: {
        ...defaultCourseData.course_details.schedule,
        time: str(schedule.time),
        days: str(schedule.days),
      },
      location: str(course.location),
      instructor_name: str(course.instructorName),
      organization: str(course.organization),
      role: str(course.role),
      contact_phone: str(course.contactPhone),
      contact_email: str(course.contactEmail),
      show_contact_public: course.showContactPublicly !== false,
      course_type: str(course.courseType) as CourseData["course_details"]["course_type"],
      age_range: str(course.ageRange),
      sector: str(course.sector) as CourseData["course_details"]["sector"],
      gender_separation: str(course.genderSeparation) as CourseData["course_details"]["gender_separation"],
    },
    design_preferences: prefs,
    branding: {
      ...defaultCourseData.branding,
      logos: logos as CourseData["branding"]["logos"],
      logo: (logos[0] ?? null) as CourseData["branding"]["logo"],
      theme: {
        ...defaultCourseData.branding.theme,
        font_family: str(theme.fontFamily) || defaultCourseData.branding.theme.font_family,
        colors: theme.primary
          ? { primary: str(theme.primary), accent: str(theme.accent) }
          : undefined,
      } as CourseData["branding"]["theme"],
    },
    generated_assets: reusable
      ? {
          background_url: background,
          background_thumb_url: str(assets.backgroundThumbUrl) || background,
          ...(cleanFocus(assets.backgroundFocus) ? { background_focus: { url: background, ...cleanFocus(assets.backgroundFocus)! } } : {}),
          scene_sig: sceneSignature(prefs),
        }
      : {},
    landing_config: {
      extended_description: str(course.extendedDescription),
      faq_text: str(course.faqText),
      syllabus_text: str(course.syllabusText),
      requires_interview: form.requiresInterview === true,
      referral_options: Array.isArray(form.referralOptions) ? (form.referralOptions as string[]) : [],
      show_partner_logos: partnerLogos.length > 0,
      payment_link: str(form.paymentLink),
      hidden,
      co_guide_email: "",
      notify_registrants: form.notifyRegistrants === true,
      custom_questions: cleanQuestions(form.customQuestions),
      hide_email: form.hideEmail === true,
    },
    metadata: { price: row.price } as CourseData["metadata"],
  };
}
