import { SITE_NAME } from "@/constants/site";
import { sendEmail } from "@/lib/email/provider";
import { getServerBaseUrlFromEnv } from "@/lib/server-base-url";

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const s = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

/** The confirmation a registrant gets when the guide switched on "send a message to registrants". */
export function buildRegistrationConfirmation(opts: {
  fullName: string;
  course: Record<string, unknown>;
  landingId: string;
  baseUrl?: string;
}): { subject: string; html: string; text: string } {
  const course = opts.course;
  const schedule = (course.schedule && typeof course.schedule === "object" ? course.schedule : {}) as Record<string, unknown>;
  const title = s(course.title) || "הפעילות";
  const rows: [string, string][] = [
    ["תאריכים", s(schedule.dates)],
    ["ימים", s(schedule.days)],
    ["שעות", s(schedule.time)],
    ["מיקום", s(course.location)],
    // hidden from the youth on the page, so also not in their email
    ["איש קשר", course.showContactPublicly === false ? "" : [s(course.instructorName), s(course.contactPhone), s(course.contactEmail)].filter(Boolean).join(" · ")],
  ].filter((r): r is [string, string] => Boolean(r[1]));

  const link = opts.baseUrl ? `${opts.baseUrl.replace(/\/$/, "")}/l/${opts.landingId}` : "";
  const subject = `קיבלנו את ההרשמה שלך: ${title}`;
  const name = opts.fullName.trim();
  const html = `
    <div dir="rtl" style="font-family: Arial, sans-serif; line-height: 1.6;">
      <h1 style="font-size:20px;">${escapeHtml(name ? `${name}, ` : "")}קיבלנו את ההרשמה שלך</h1>
      <p>נרשמת ל<strong>${escapeHtml(title)}</strong>. נחזור אליך עם פרטים נוספים.</p>
      ${
        rows.length
          ? `<table style="border-collapse:collapse;">${rows
              .map(
                ([k, v]) =>
                  `<tr><td style="padding:2px 12px 2px 0;color:#555;">${escapeHtml(k)}</td><td>${escapeHtml(v)}</td></tr>`
              )
              .join("")}</table>`
          : ""
      }
      ${link ? `<p><a href="${escapeHtml(link)}">לדף הפעילות</a></p>` : ""}
      <p style="font-size:12px;color:#666;">${escapeHtml(SITE_NAME)}</p>
    </div>
  `;
  const text = [
    `${name ? `${name}, ` : ""}קיבלנו את ההרשמה שלך ל${title}.`,
    ...rows.map(([k, v]) => `${k}: ${v}`),
    link,
  ]
    .filter(Boolean)
    .join("\n");
  return { subject, html, text };
}

/** Fire and forget: a failed email must never fail the registration. */
export async function sendRegistrationConfirmation(opts: {
  to: string;
  fullName: string;
  course: Record<string, unknown>;
  landingId: string;
}): Promise<void> {
  try {
    const { subject, html, text } = buildRegistrationConfirmation({
      fullName: opts.fullName,
      course: opts.course,
      landingId: opts.landingId,
      baseUrl: getServerBaseUrlFromEnv() || undefined,
    });
    const result = await sendEmail({ to: opts.to, subject, html, text });
    if (!result.ok && !result.skipped) {
      console.warn("[registrant-email] send failed:", result.error);
    }
  } catch (error) {
    console.error("[registrant-email] failed:", error);
  }
}
