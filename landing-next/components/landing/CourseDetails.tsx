import type { ReactNode } from "react";
import { OptimizedImage } from "@/components/ui/OptimizedImage";
import { AboutBlocks } from "./AboutBlocks";
import { DetailItem } from "./DetailItem";
import { FaqAccordion } from "./FaqAccordion";
import { SyllabusTimeline } from "./SyllabusTimeline";
import type { LandingPageData } from "@/types/landing";
import {
  COURSE_TYPE_OPTIONS,
  GENDER_SEPARATION_OPTIONS,
  SECTOR_OPTIONS,
  TARGET_AUDIENCE_LABELS,
} from "@/types/course";
import { contactViewFor } from "@/lib/landings/contact-visibility";
import { scheduleDatesLabel } from "@/lib/landings/date-range";
import { labelFor, localizeAudienceText, tr, type Lang } from "@/lib/i18n";

interface CourseDetailsProps {
  course: LandingPageData["course"];
  partnerLogos?: LandingPageData["assets"]["partnerLogos"];
  lang?: Lang;
  /** Signed-in guide or admin: sees contact details that are hidden from the public. */
  viewerIsStaff?: boolean;
}

export function CourseDetails({ course, partnerLogos, lang = "he", viewerIsStaff = false }: CourseDetailsProps) {
  const contact = contactViewFor(course, viewerIsStaff);
  const sectorOption =
    course.sector && course.sector !== "general"
      ? SECTOR_OPTIONS.find((o) => o.value === course.sector)
      : undefined;
  const sectorLabel = sectorOption && labelFor(lang, "sector", sectorOption.value, sectorOption.label);
  const genderOption =
    course.genderSeparation && course.genderSeparation !== "everyone"
      ? GENDER_SEPARATION_OPTIONS.find((o) => o.value === course.genderSeparation)
      : undefined;
  const genderLabel = genderOption && labelFor(lang, "gender", genderOption.value, genderOption.label);
  const courseTypeOption = course.courseType
    ? COURSE_TYPE_OPTIONS.find((o) => o.value === course.courseType)
    : undefined;
  const courseTypeLabel =
    courseTypeOption && labelFor(lang, "courseType", courseTypeOption.value, courseTypeOption.label);

  const details = [
    { icon: "calendar_month", label: tr(lang, "detail.dates"), value: scheduleDatesLabel(course, lang) },
    { icon: "schedule", label: tr(lang, "detail.hours"), value: course.schedule.time },
    { icon: "event_repeat", label: tr(lang, "detail.days"), value: course.schedule.days },
    { icon: "location_on", label: tr(lang, "detail.location"), value: course.location },
    { icon: "hourglass_top", label: tr(lang, "detail.duration"), value: course.duration },
    {
      icon: "group",
      label: tr(lang, "detail.audience"),
      value: course.targetAudience
        ? localizeAudienceText(lang, course.targetAudience, TARGET_AUDIENCE_LABELS)
        : course.targetAudience,
    },
    { icon: "cake", label: tr(lang, "detail.ageRange"), value: course.ageRange },
    { icon: "diversity_3", label: tr(lang, "detail.sector"), value: sectorLabel },
    { icon: "wc", label: tr(lang, "detail.gender"), value: genderLabel },
    { icon: "category", label: tr(lang, "detail.courseType"), value: courseTypeLabel },
    {
      icon: "account_tree",
      label: tr(lang, "detail.programAreas"),
      value: course.programAreas?.length ? course.programAreas.join(", ") : undefined,
    },
    {
      icon: "call",
      label: contact?.staffOnly ? tr(lang, "detail.contactStaff") : tr(lang, "detail.contact"),
      value: contact?.text,
    },
  ].filter((d) => d.value); // Only show items with values

  const logos = partnerLogos?.filter((l) => l.url) || [];

  return (
    <div className="lg:col-span-2 space-y-8">
      {course.extendedDescription && (
        <SectionFrame title={tr(lang, "landing.sectionAbout")}>
          <AboutBlocks text={course.extendedDescription} />
        </SectionFrame>
      )}

      {course.syllabusText && (
        <SectionFrame title={tr(lang, "landing.sectionSyllabus")}>
          <SyllabusTimeline text={course.syllabusText} />
        </SectionFrame>
      )}

      {course.faqText && (
        <SectionFrame title={tr(lang, "landing.sectionFaq")}>
          <FaqAccordion text={course.faqText} />
        </SectionFrame>
      )}

      {details.length > 0 && (
        <SectionFrame title={tr(lang, "landing.sectionDetails")}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {details.map((detail) => (
              <DetailItem
                key={detail.icon}
                icon={detail.icon}
                label={detail.label}
                value={detail.value!}
              />
            ))}
          </div>
        </SectionFrame>
      )}

      {logos.length > 0 && (
        <SectionFrame title={tr(lang, "landing.sectionPartners")}>
          <div className="flex flex-wrap items-center gap-6">
            {logos.map((logo) => (
              <OptimizedImage
                key={logo.id}
                src={logo.url}
                alt={logo.name}
                width={140}
                height={48}
                className="h-12 w-auto max-w-[140px] object-contain"
              />
            ))}
          </div>
        </SectionFrame>
      )}
    </div>
  );
}

function SectionFrame({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section
      className="rounded-2xl p-6 md:p-8"
      style={{
        background: "var(--color-surface)",
        border: "1px solid color-mix(in srgb, var(--primary) 16%, var(--color-border))",
      }}
    >
      <div className="mb-5">
        <span
          aria-hidden
          className="mb-3 block h-1 w-10 rounded-full"
          style={{ background: "var(--primary)" }}
        />
        <h2 className="text-2xl font-extrabold text-[var(--color-text)]">{title}</h2>
      </div>
      {children}
    </section>
  );
}
