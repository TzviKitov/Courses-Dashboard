import { Resend } from "resend";
import { SITE_NAME } from "@/constants/site";
import { addressesFor } from "@/lib/auth/linked-emails";

export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  text?: string;
  idempotencyKey?: string;
  attachments?: { filename: string; content: Buffer }[];
}

export interface SendEmailResult {
  ok: boolean;
  id?: string;
  error?: string;
  skipped?: boolean;
}

const EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

function encodeRfc2047(displayName: string): string {
  return `=?UTF-8?B?${Buffer.from(displayName, "utf8").toString("base64")}?=`;
}

const FALLBACK_FROM = `${encodeRfc2047(SITE_NAME)} <onboarding@resend.dev>`;

/**
 * Resend rejects quoted-wrapped env values and some raw UTF-8 display names.
 * Keep a parseable `email` or `Name <email>` / encoded-name form.
 */
export function normalizeEmailFrom(raw: string | undefined | null): string {
  if (!raw) return FALLBACK_FROM;
  let s = raw.replace(/^\uFEFF/, "").trim();
  if (
    (s.startsWith('"') && s.endsWith('"')) ||
    (s.startsWith("'") && s.endsWith("'"))
  ) {
    s = s.slice(1, -1).trim();
  }
  const angled = s.match(/^(.*)<([^<>]+)>$/);
  if (angled) {
    const name = angled[1].trim().replace(/^["']|["']$/g, "");
    const email = angled[2].trim();
    if (!EMAIL_RE.test(email)) return FALLBACK_FROM;
    if (!name) return email;
    if (/^[\x20-\x7E]+$/.test(name) && !/[<>,"]/.test(name)) {
      return `${name} <${email}>`;
    }
    return `${encodeRfc2047(name)} <${email}>`;
  }
  if (EMAIL_RE.test(s)) return s;
  return FALLBACK_FROM;
}

export function extractEmailAddress(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const normalized = normalizeEmailFrom(raw);
  const angled = normalized.match(/<([^<>]+)>/);
  const email = (angled ? angled[1] : normalized).trim().toLowerCase();
  return EMAIL_RE.test(email) ? email : null;
}

function getResend(): Resend | null {
  const key = process.env.RESEND_API_KEY;
  if (!key) return null;
  return new Resend(key);
}

/** Optional real mailbox for replies. A reachable Reply-To makes a sender look less automated. */
export function getEmailReplyTo(): string | null {
  return extractEmailAddress(process.env.EMAIL_REPLY_TO);
}

export function getEmailFrom(): string {
  return normalizeEmailFrom(process.env.EMAIL_FROM);
}

function resendErrorMessage(error: unknown): string {
  if (!error) return "send failed";
  if (typeof error === "string") return error;
  if (typeof error === "object") {
    const e = error as { message?: string; name?: string };
    return e.message || e.name || "send failed";
  }
  return "send failed";
}

/**
 * Send via Resend. If RESEND_API_KEY missing, logs and returns skipped.
 */
export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const resend = getResend();
  if (!resend) {
    console.warn("[email] RESEND_API_KEY missing, email not sent");
    return { ok: true, skipped: true };
  }

  const from = getEmailFrom();
  if (from === FALLBACK_FROM) {
    console.warn(
      "[email] EMAIL_FROM missing/invalid: sending from onboarding@resend.dev, which only delivers to the Resend account owner"
    );
  }

  const { data, error } = await resend.emails.send(
    {
      from,
      ...(getEmailReplyTo() ? { replyTo: getEmailReplyTo()! } : {}),
      to: await addressesFor(input.to),
      subject: input.subject,
      html: input.html,
      text: input.text,
      ...(input.attachments ? { attachments: input.attachments } : {}),
    },
    input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : {}
  );

  if (error) {
    console.error("[email] send failed:", error);
    return { ok: false, error: resendErrorMessage(error) };
  }

  return { ok: true, id: data?.id };
}

export function buildCourseOpenEmail(opts: {
  courseTitle: string;
  landingUrl: string;
  registrantsUrl: string;
  bannerUrl?: string | null;
}): { subject: string; html: string; text: string } {
  const subject = `פתיחת מענה: ${opts.courseTitle}`;
  const html = `
    <div dir="rtl" style="font-family: Arial, sans-serif; line-height: 1.5;">
      <h1>${escapeHtml(opts.courseTitle)}</h1>
      <p>המענה נפתח. להלן הקישורים:</p>
      ${
        opts.bannerUrl
          ? `<p><img src="${escapeHtml(opts.bannerUrl)}" alt="" style="max-width:100%;border-radius:8px;" /></p>`
          : ""
      }
      <p><a href="${escapeHtml(opts.landingUrl)}">דף הנחיתה</a></p>
      <p><a href="${escapeHtml(opts.registrantsUrl)}">רשימת נרשמים (צפייה וייצוא)</a></p>
    </div>
  `;
  const text = `${opts.courseTitle}\nדף נחיתה: ${opts.landingUrl}\nנרשמים: ${opts.registrantsUrl}`;
  return { subject, html, text };
}

export function buildClosingEmail(opts: {
  courseTitle: string;
  editUrl: string;
}): { subject: string; html: string; text: string } {
  const subject = `ההרשמה נסגרת מחר: ${opts.courseTitle}`;
  const html = `
    <div dir="rtl" style="font-family: Arial, sans-serif; line-height: 1.5;">
      <h1>${escapeHtml(opts.courseTitle)}</h1>
      <p>ההרשמה נסגרת מחר. רוצים להאריך או לשנות?</p>
      <p><a href="${escapeHtml(opts.editUrl)}" style="display:inline-block;padding:10px 16px;background:#0d9488;color:#fff;border-radius:6px;text-decoration:none;">להאריך או לשנות תאריך</a></p>
      <p style="font-size:12px;color:#666;">כדי להאריך משנים את תאריך ההתחלה. אם לא עושים כלום, ההרשמה נסגרת.</p>
    </div>
  `;
  return { subject, html, text: `${subject}\n${opts.editUrl}` };
}

export function buildFormEmail(opts: {
  formLabel: string;
  courseTitle: string;
  formUrl: string;
  isReminder?: boolean;
  recipientEmail?: string;
}): { subject: string; html: string; text: string } {
  const prefix = opts.isReminder ? "תזכורת: " : "";
  const subject = `${prefix}${opts.formLabel} — ${opts.courseTitle}`;
  const html = `
    <div dir="rtl" style="font-family: Arial, sans-serif; line-height: 1.5;">
      <h1>${escapeHtml(opts.formLabel)}</h1>
      <p>מענה: <strong>${escapeHtml(opts.courseTitle)}</strong></p>
      <p>${opts.isReminder ? "עדיין חסר מידע. " : ""}לחצו, התחברו ומלאו:</p>
      <p><a href="${escapeHtml(opts.formUrl)}" style="display:inline-block;padding:10px 16px;background:#0d9488;color:#fff;border-radius:6px;text-decoration:none;">מילוי הטופס</a></p>
      <p style="font-size:12px;color:#666;">או העתיקו: ${escapeHtml(opts.formUrl)}</p>
      <p style="font-size:11px;color:#888;margin-top:24px;">
        להסרה מדיוור שיווקי: ${escapeHtml(unsubscribeUrl(opts.recipientEmail))}
      </p>
    </div>
  `;
  const text = `${subject}\n${opts.formUrl}`;
  return { subject, html, text };
}

function unsubscribeUrl(email?: string | null): string {
  const base = (process.env.NEXT_PUBLIC_BASE_URL || "").replace(/\/$/, "");
  const url = `${base}/api/unsubscribe`;
  if (!email) return url;
  return `${url}?email=${encodeURIComponent(email)}`;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
