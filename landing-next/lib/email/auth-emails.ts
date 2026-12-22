import { SITE_DESCRIPTION, SITE_NAME } from "@/constants/site";
import { sendEmail, type SendEmailResult } from "@/lib/email/provider";

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function sendInstructorApprovedEmail(opts: {
  to: string;
  displayName?: string | null;
  loginUrl: string;
  extraTo?: string | null;
}): Promise<SendEmailResult> {
  const name = opts.displayName?.trim() || "מדריך/ה";
  const subject = `ההרשמה שלך אושרה — ${SITE_NAME}`;
  const html = `
    <div dir="rtl" style="font-family: Arial, sans-serif; line-height: 1.6;">
      <h1>שלום ${escapeHtml(name)},</h1>
      <p>ההרשמה שלך כמדריך/ה אושרה. אפשר להתחיל ליצור מענים.</p>
      <p><a href="${escapeHtml(opts.loginUrl)}">כניסה למערכת</a></p>
    </div>
  `;
  const text = `שלום ${name},\nההרשמה אושרה.\nכניסה: ${opts.loginUrl}`;

  const result = await sendEmail({ to: opts.to, subject, html, text });
  if (opts.extraTo?.trim()) {
    await sendEmail({
      to: opts.extraTo.trim(),
      subject: `עותק: אישור מדריך — ${name}`,
      html: `<div dir="rtl"><p>נשלח אישור הרשמה אל ${escapeHtml(opts.to)} עבור ${escapeHtml(name)}.</p></div>`,
      text: `אישור נשלח אל ${opts.to} עבור ${name}`,
    });
  }
  return result;
}

/**
 * Invitation to join as a guide. Written as a personal, contextual note (who invited,
 * what the system is, what happens next) rather than a bare "set your password"
 * link, which mail filters read as phishing when it comes from an unknown sender.
 */
export function buildInstructorInviteEmail(opts: {
  displayName?: string | null;
  inviterName?: string | null;
  joinUrl: string;
  /** "admin": an invitation to the management team instead of the guides team. */
  role?: "instructor" | "admin";
  /** For people who tried to register and could not: thank them and apologise. */
  thanks?: boolean;
}): { subject: string; html: string; text: string } {
  const name = opts.displayName?.trim() || "";
  const inviter = opts.inviterName?.trim() || "";
  const greeting = name ? `היי ${name},` : "היי,";
  // No gender slashes ("הזמין/ה") and no brackets: they read like a template and
  // render badly in right-to-left clients.
  const isAdmin = opts.role === "admin";
  const team = isAdmin ? "צוות הניהול" : "צוות המדריכים";
  const subject = `הזמנה להצטרף ל${team} ב${SITE_NAME}`;
  const from = inviter ? `מ${inviter}` : "ממנהלי המערכת";
  const intro = `קיבלת הזמנה ${from} להצטרף ל${team} ב${SITE_NAME}.${isAdmin ? " ההרשאה כוללת ניהול מענים, מדריכים ונרשמים." : ""}`;
  const about = `${SITE_NAME} היא מערכת ל${SITE_DESCRIPTION}.`;
  const how = "כדי להצטרף, פותחים את הקישור ובוחרים איך להיכנס:";
  const ignore = "אם לא ציפית להזמנה הזאת, אפשר פשוט להתעלם ממנה.";

  if (opts.thanks) {
    const lines = [
      `תודה שנרשמת ל${SITE_NAME}! הייתה אצלנו תקלה בהרשמה, ואנחנו מתנצלים עליה.`,
      "פתחנו לך חשבון, ובקישור הזה קובעים סיסמה (או נכנסים עם Google):",
    ];
    return {
      subject: "תודה על ההרשמה",
      html: `
    <div dir="rtl" lang="he" style="font-family: Arial, sans-serif; line-height: 1.7; color: #1a1a1a; text-align: right;">
      <p>${escapeHtml(greeting)}</p>
      <p>${escapeHtml(lines[0])}</p>
      <p>${escapeHtml(lines[1])}</p>
      <p dir="ltr" style="text-align: right;"><a href="${escapeHtml(opts.joinUrl)}">${escapeHtml(opts.joinUrl)}</a></p>
    </div>
  `,
      text: [greeting, ...lines, opts.joinUrl].join("\n\n"),
    };
  }

  const html = `
    <div dir="rtl" lang="he" style="font-family: Arial, sans-serif; line-height: 1.7; color: #1a1a1a; text-align: right;">
      <p>${escapeHtml(greeting)}</p>
      <p>${escapeHtml(intro)} ${escapeHtml(about)}</p>
      <p>${escapeHtml(how)}</p>
      <p dir="ltr" style="text-align: right;"><a href="${escapeHtml(opts.joinUrl)}">${escapeHtml(opts.joinUrl)}</a></p>
      <p style="color:#555;font-size:13px;">${escapeHtml(ignore)}</p>
    </div>
  `;
  const text = [greeting, `${intro} ${about}`, how, opts.joinUrl, ignore].join("\n\n");
  return { subject, html, text };
}

export async function sendInstructorInviteEmail(opts: {
  to: string;
  displayName?: string | null;
  inviterName?: string | null;
  setPasswordUrl: string;
  role?: "instructor" | "admin";
  thanks?: boolean;
}): Promise<SendEmailResult> {
  const { subject, html, text } = buildInstructorInviteEmail({
    thanks: opts.thanks,
    role: opts.role,
    displayName: opts.displayName,
    inviterName: opts.inviterName,
    joinUrl: opts.setPasswordUrl,
  });
  return sendEmail({ to: opts.to, subject, html, text });
}

/** The sign-in page on the same site as one of our own links. */
function loginUrlFrom(link: string): string {
  try {
    return `${new URL(link).origin}/auth/login`;
  } catch {
    return "/auth/login";
  }
}

export async function sendPasswordResetEmail(opts: {
  to: string;
  setPasswordUrl: string;
}): Promise<SendEmailResult> {
  const subject = `איפוס סיסמה — ${SITE_NAME}`;
  const html = `
    <div dir="rtl" style="font-family: Arial, sans-serif; line-height: 1.6;">
      <h1>איפוס סיסמה</h1>
      <p>קיבלנו בקשה לאיפוס סיסמה. לחץ/י להגדרת סיסמה חדשה:</p>
      <p><a href="${escapeHtml(opts.setPasswordUrl)}">הגדרת סיסמה חדשה</a></p>
      <p>אפשר גם להיכנס בלי סיסמה, עם חשבון Google, מעמוד הכניסה: <a href="${escapeHtml(loginUrlFrom(opts.setPasswordUrl))}">כניסה</a></p>
      <p style="font-size:12px;color:#666;">אם לא ביקשת איפוס — אפשר להתעלם מהמייל.</p>
    </div>
  `;
  const text = `איפוס סיסמה: ${opts.setPasswordUrl}`;
  return sendEmail({ to: opts.to, subject, html, text });
}

/** The person's permanent personal link, mailed again (it never expires and opening it twice is harmless). */
export async function sendWelcomeLinkEmail(opts: {
  to: string;
  displayName?: string | null;
  welcomeUrl: string;
}): Promise<SendEmailResult> {
  const subject = `הקישור האישי שלך — ${SITE_NAME}`;
  const hello = opts.displayName ? `שלום ${escapeHtml(opts.displayName)},` : "שלום,";
  const html = `
    <div dir="rtl" style="font-family: Arial, sans-serif; line-height: 1.6;">
      <h1>${hello}</h1>
      <p>הקישור הקודם כבר לא תקף, אז הנה קישור חדש. הקישור הזה לא פג ואפשר לפתוח אותו כמה פעמים שצריך:</p>
      <p><a href="${escapeHtml(opts.welcomeUrl)}">כניסה ל${escapeHtml(SITE_NAME)}</a></p>
      <p>אפשר לקבוע בו סיסמה, או להיכנס בלי סיסמה עם Google.</p>
      <p style="font-size:12px;color:#666;">אם לא ביקשת קישור, אפשר להתעלם מהמייל.</p>
    </div>
  `;
  const text = `הקישור האישי שלך (לא פג): ${opts.welcomeUrl}`;
  return sendEmail({ to: opts.to, subject, html, text });
}
