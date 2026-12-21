import type { CourseType } from "@/types/course";
import type { TKey } from "@/lib/i18n";

type TypedBase = "landing.sectionAbout" | "landing.sectionDetails" | "detail.duration" | "reg.title";

/**
 * The wording of the public page follows the type the staff member chose: an event, a
 * training/group, or a year-round service ("מענה", also used when no type is saved).
 */
export function byCourseType(base: TypedBase, courseType?: CourseType | null): TKey {
  return courseType === "one_time" || courseType === "training" ? `${base}.${courseType}` : base;
}
