import { resolveOwnerEmails } from "@/lib/admin/owner-emails";
import { listLandingInstructorIds } from "@/lib/auth/profiles";
import { formatSlot } from "@/lib/landings/interview-time";
import { sendEmail } from "@/lib/email/provider";
import { getServerBaseUrlFromEnv } from "@/lib/server-base-url";
import { getSupabaseAdmin } from "@/lib/supabase/server";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function icsText(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}
function icsTime(iso: string): string {
  return new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}
/** Calendar lines are limited to 75 bytes; longer ones continue on the next line after a space. */
function fold(line: string): string {
  let out = "";
  let size = 0;
  for (const ch of line) {
    const n = Buffer.byteLength(ch, "utf8");
    if (size + n > 74) {
      out += "\r\n ";
      size = 1;
    }
    out += ch;
    size += n;
  }
  return out;
}

export interface IcsInput {
  /** Same uid for the same person, so a new time replaces the old one in the calendar. */
  uid: string;
  startsAt: string;
  endsAt: string;
  title: string;
  location?: string;
  description?: string;
  cancelled?: boolean;
  now?: Date;
}

export function buildIcs(e: IcsInput): string {
  const now = e.now ?? new Date();
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Abuyoyo//Interviews//HE",
    `METHOD:${e.cancelled ? "CANCEL" : "PUBLISH"}`,
    "BEGIN:VEVENT",
    `UID:${e.uid}`,
    `SEQUENCE:${Math.floor(now.getTime() / 1000)}`,
    `DTSTAMP:${icsTime(now.toISOString())}`,
    `DTSTART:${icsTime(e.startsAt)}`,
    `DTEND:${icsTime(e.endsAt)}`,
    `SUMMARY:${icsText(e.title)}`,
    ...(e.location ? [`LOCATION:${icsText(e.location)}`] : []),
    ...(e.description ? [`DESCRIPTION:${icsText(e.description)}`] : []),
    `STATUS:${e.cancelled ? "CANCELLED" : "CONFIRMED"}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ]
    .map(fold)
    .join("\r\n");
}

/** The account emails of the activity's guide and co-guides. */
export async function guideEmails(landingId: string, ownerId: string | null): Promise<string[]> {
  const ids = [ownerId, ...(await listLandingInstructorIds(landingId))];
  const map = await resolveOwnerEmails(ids);
  return [...new Set([...map.values()].filter((e) => e.includes("@")).map((e) => e.toLowerCase()))];
}

export interface InviteResult {
  guide: boolean;
  youth: "sent" | "no_email" | "failed";
}

/**
 * Tell the guides and the registrant about an approved (or cancelled) interview, with a calendar
 * file. The registrant's address is what was typed in the form; it is only used here, after a
 * guide approved, so the form cannot be used to mail strangers on its own.
 */
export async function sendInterviewInvite(opts: {
  landingId: string;
  ownerId: string | null;
  course: Record<string, unknown>;
  registration: { id: string; full_name: string; phone: string; email: string | null };
  startsAt: string;
  endsAt: string;
  cancelled?: boolean;
}): Promise<InviteResult> {
  const { registration: reg, course, cancelled } = opts;
  const activity = typeof course.title === "string" && course.title ? course.title : "מענה";
  const location = typeof course.location === "string" ? course.location : "";
  const when = formatSlot(opts.startsAt);
  const uid = `interview-${reg.id}@abuyoyo`;
  const word = cancelled ? "בוטל" : "נקבע";

  const send = async (to: string, title: string, lines: string[]) => {
    const ics = buildIcs({ uid, startsAt: opts.startsAt, endsAt: opts.endsAt, title, location, description: lines.join("\n"), cancelled });
    const result = await sendEmail({
      to,
      subject: `${cancelled ? "ביטול: " : ""}${title}, ${when}`,
      html: `<div dir="rtl" style="font-family: Arial, sans-serif; line-height: 1.6;"><h2>הראיון ${word}</h2>${lines.map((l) => `<p>${esc(l)}</p>`).join("")}</div>`,
      text: [`הראיון ${word}`, ...lines].join("\n"),
      attachments: [{ filename: "interview.ics", content: Buffer.from(ics, "utf8") }],
    });
    return result.ok && !result.skipped;
  };

  const common = [`מתי: ${when}`, ...(location ? [`איפה: ${location}`] : [])];
  let guide = false;
  for (const to of await guideEmails(opts.landingId, opts.ownerId)) {
    const ok = await send(to, `ראיון עם ${reg.full_name} (${activity})`, [...common, `טלפון: ${reg.phone}`]);
    guide = guide || ok;
  }
  let youth: InviteResult["youth"] = "no_email";
  if (reg.email && reg.email.includes("@")) {
    youth = (await send(reg.email, `ראיון קבלה: ${activity}`, [`היי ${reg.full_name},`, ...common])) ? "sent" : "failed";
  }
  return { guide, youth };
}

export interface PendingLine {
  recipient: string;
  landingId: string;
  title: string;
  count: number;
}

/** One reminder per guide, listing every activity of theirs that still has interviews to approve. */
export function buildPendingReminders(lines: PendingLine[], baseUrl: string): { to: string; subject: string; html: string; text: string }[] {
  const byGuide = new Map<string, PendingLine[]>();
  for (const l of lines) byGuide.set(l.recipient, [...(byGuide.get(l.recipient) ?? []), l]);
  return [...byGuide.entries()].map(([to, list]) => {
    const total = list.reduce((n, l) => n + l.count, 0);
    const subject = total === 1 ? "ראיון אחד מחכה לאישור שלך" : `${total} ראיונות מחכים לאישור שלך`;
    const url = (l: PendingLine) => `${baseUrl}/dashboard/my/${l.landingId}/interviews`;
    return {
      to,
      subject,
      html: `<div dir="rtl" style="font-family: Arial, sans-serif; line-height: 1.6;"><h2>${subject}</h2>${list
        .map((l) => `<p><a href="${esc(url(l))}">${esc(l.title)}</a>: ${l.count}</p>`)
        .join("")}<p style="font-size:12px;color:#666;">התזכורת נשלחת פעם ביום עד שמאשרים.</p></div>`,
      text: [subject, ...list.map((l) => `${l.title} (${l.count}): ${url(l)}`)].join("\n"),
    };
  });
}

/** Daily: remind guides about booked future interviews nobody approved yet. */
export async function sendPendingInterviewReminders(now: Date = new Date()): Promise<number> {
  const admin = getSupabaseAdmin();
  const { data: slots, error } = await admin
    .from("interview_slots")
    .select("landing_id, registration_id")
    .not("registration_id", "is", null)
    .is("approved_at", null)
    .gt("starts_at", now.toISOString());
  if (error) throw new Error(error.message);
  if (!slots?.length) return 0;

  const { data: regs } = await admin.from("registrations").select("id, cancelled_at").in("id", slots.map((s) => s.registration_id as string));
  const active = new Set((regs ?? []).filter((r) => !r.cancelled_at).map((r) => r.id as string));
  const counts = new Map<string, number>();
  for (const s of slots) {
    if (active.has(s.registration_id as string)) counts.set(s.landing_id as string, (counts.get(s.landing_id as string) ?? 0) + 1);
  }

  const lines: PendingLine[] = [];
  for (const [landingId, count] of counts) {
    const { data: landing } = await admin.from("landings").select("owner_id, course").eq("id", landingId).maybeSingle();
    if (!landing) continue;
    const title = (landing.course as { title?: string } | null)?.title || "מענה";
    for (const recipient of await guideEmails(landingId, landing.owner_id as string | null)) {
      lines.push({ recipient, landingId, title, count });
    }
  }

  const day = now.toISOString().slice(0, 10);
  let sent = 0;
  for (const mail of buildPendingReminders(lines, getServerBaseUrlFromEnv() || "http://localhost:3000")) {
    const result = await sendEmail({ ...mail, idempotencyKey: `interview-pending/${day}/${mail.to}` });
    if (result.ok) sent += 1;
    else console.error("interview reminder failed:", result.error);
  }
  return sent;
}
