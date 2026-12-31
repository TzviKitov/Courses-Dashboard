import Link from "next/link";
import { getRegistrationState } from "@/lib/landings/availability";

export interface StaffCourseItem {
  id: string;
  course: {
    title?: string;
    description?: string;
    courseType?: string;
    location?: string;
    schedule?: { time?: string; days?: string };
  };
  assets: { bannerThumbUrl?: string };
  start_date: string | null;
  end_date: string | null;
}

const TYPE_LABEL: Record<string, string> = {
  one_time: "אירוע",
  training: "הכשרה",
  year_round: "מענה",
};

/** 2027-01-03 -> 3.1.2027 */
export function shortDate(iso: string | null | undefined): string | null {
  const m = iso ? /^(\d{4})-(\d{2})-(\d{2})/.exec(iso) : null;
  return m ? `${Number(m[3])}.${Number(m[2])}.${m[1]}` : null;
}

function datesLabel(item: StaffCourseItem): string {
  const start = shortDate(item.start_date);
  const end = shortDate(item.end_date);
  if (start && end) return start === end ? start : `${start} עד ${end}`;
  return start || end || "תאריך גמיש";
}

const STATUS = {
  open: { label: "פתוח להרשמה", bg: "#DCEFE0", fg: "#1F5A33" },
  closed: { label: "ההרשמה נסגרה", bg: "#F3E6C8", fg: "#6B4E0B" },
  ended: { label: "הסתיים", bg: "#E6E6E6", fg: "#4A4A4A" },
} as const;

/** One internal course / training for the staff: picture, what it is, when, and whether it is open. */
export function StaffCourseCard({ item }: { item: StaffCourseItem }) {
  const type = TYPE_LABEL[item.course?.courseType ?? ""] ?? "מענה";
  const state = getRegistrationState({
    startDate: item.start_date,
    endDate: item.end_date,
    courseType: item.course?.courseType,
  });
  const status = STATUS[state];
  const thumb = item.assets?.bannerThumbUrl;
  const when = [item.course?.schedule?.days, item.course?.schedule?.time].filter(Boolean).join(" · ");

  return (
    <Link
      href={`/l/${item.id}`}
      className="flex gap-3 rounded-2xl border p-3 hover-nudge"
      style={{ background: "var(--brand-surface)", borderColor: "var(--brand-border)", color: "var(--brand-text)" }}
    >
      <div
        className="relative shrink-0 w-24 h-24 sm:w-32 sm:h-28 rounded-xl overflow-hidden flex items-center justify-center"
        style={{ background: "var(--brand-accent-soft)" }}
      >
        {thumb ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={thumb} alt="" className="absolute inset-0 w-full h-full object-cover" loading="lazy" />
        ) : (
          <span className="material-symbols-rounded" aria-hidden style={{ fontSize: 32, color: "var(--brand-text-muted)" }}>
            school
          </span>
        )}
      </div>
      <div className="min-w-0 flex-1 flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-bold rounded-full px-2.5 py-0.5" style={{ background: "var(--brand-accent-soft)", color: "var(--brand-text)" }}>
            {type}
          </span>
          <span className="text-xs font-bold rounded-full px-2.5 py-0.5" style={{ background: status.bg, color: status.fg }}>
            {status.label}
          </span>
        </div>
        <h3 className="font-bold leading-snug">{item.course?.title || "ללא כותרת"}</h3>
        {item.course?.description ? (
          <p className="text-sm line-clamp-2" style={{ color: "var(--brand-text-muted)" }}>
            {item.course.description}
          </p>
        ) : null}
        <p className="text-xs mt-auto flex flex-wrap items-center gap-x-3 gap-y-0.5" style={{ color: "var(--brand-text-muted)" }}>
          <span className="inline-flex items-center gap-1">
            <span className="material-symbols-rounded" aria-hidden style={{ fontSize: 16 }}>calendar_month</span>
            <bdi>{datesLabel(item)}</bdi>
          </span>
          {when ? <span><bdi>{when}</bdi></span> : null}
          {item.course?.location ? (
            <span className="inline-flex items-center gap-1">
              <span className="material-symbols-rounded" aria-hidden style={{ fontSize: 16 }}>location_on</span>
              {item.course.location}
            </span>
          ) : null}
        </p>
      </div>
    </Link>
  );
}
