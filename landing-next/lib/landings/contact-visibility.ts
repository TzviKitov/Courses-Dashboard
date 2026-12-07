/**
 * Whether the guide's contact details are shown on the public (youth) site.
 *
 * The guide can switch it off. Then the youth do not see the details, but signed-in staff
 * (guides and coordinators) still do, with a note that they are for staff only. The contact person
 * can be someone else (another coordinator): these are just the details typed for the activity.
 */

export interface ContactCourse {
  instructorName?: string;
  role?: string;
  contactPhone?: string;
  contactEmail?: string;
  /** false = hidden from the public; anything else (including missing, on older pages) = shown. */
  showContactPublicly?: boolean;
}

export function isContactPublic(course: Pick<ContactCourse, "showContactPublicly">): boolean {
  return course.showContactPublicly !== false;
}

export interface ContactView {
  /** What to print. */
  text: string;
  /** True when only staff can see it (the public setting is off). */
  staffOnly: boolean;
}

/** What a visitor may see: the phone when public; everything, for staff only, when hidden; else nothing. */
export function contactViewFor(course: ContactCourse, viewerIsStaff: boolean): ContactView | null {
  const clean = (v?: string) => (typeof v === "string" ? v.trim() : "");
  if (isContactPublic(course)) {
    const phone = clean(course.contactPhone);
    return phone ? { text: phone, staffOnly: false } : null;
  }
  if (!viewerIsStaff) return null;
  const person = [clean(course.instructorName), clean(course.role)].filter(Boolean).join(", ");
  const text = [person, clean(course.contactPhone), clean(course.contactEmail)].filter(Boolean).join(" · ");
  return text ? { text, staffOnly: true } : null;
}
