/** 2027-01-03 -> 3.1.2027 (the way dates are written in Israel). Anything else is left as typed. */
export function shortDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${Number(m[3])}.${Number(m[2])}.${m[1]}` : iso;
}

export function scheduleDatesLabel(
  course: { schedule: { dates?: string; startDate?: string; endDate?: string } },
  lang: "he" | "ar" | string = "he"
): string | undefined {
  // Saved pages keep the range as one text "2027-01-03 - 2027-01-24": read the two dates back out of it.
  const saved = /^(\d{4}-\d{2}-\d{2})\s*-\s*(\d{4}-\d{2}-\d{2})$/.exec((course.schedule.dates || "").trim());
  if (course.schedule.dates && !saved && !course.schedule.startDate && !course.schedule.endDate) {
    return course.schedule.dates;
  }
  const start = shortDate(course.schedule.startDate || saved?.[1] || "");
  const end = shortDate(course.schedule.endDate || saved?.[2] || "");
  // A word between the two dates (not a dash) keeps the order right in right-to-left text:
  // the start date is read first, on the right.
  if (start && end && start !== end) return `${start} ${lang === "ar" ? "إلى" : "עד"} ${end}`;
  return start || end || undefined;
}
