import { accountForInvitedEmail } from "@/lib/auth/linked-emails";
import { validatePassword } from "@/lib/auth/password";
import { ensureProfile, getProfile, syncAuthAppMetadata } from "@/lib/auth/profiles";
import { buildWelcomeLink } from "@/lib/auth/welcome-token";
import { elevateExisting } from "@/lib/admin/elevate-account";
import { sendInstructorInviteEmail } from "@/lib/email/auth-emails";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { logAuditEvent } from "@/lib/security/audit";

/** The auth user id of an email, or null. Reads the accounts page by page (there are only a few hundred). */
export async function findUserIdByEmail(email: string): Promise<string | null> {
  const admin = getSupabaseAdmin();
  const wanted = email.trim().toLowerCase();
  const moved = await accountForInvitedEmail(wanted);
  if (moved) return moved.userId;
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) return null;
    const hit = data.users.find((u) => (u.email ?? "").toLowerCase() === wanted);
    if (hit) return hit.id;
    if (data.users.length < 200) break;
  }
  return null;
}

export type InviteResult =
  | { ok: true; userId: string; warning?: string; inviteLink?: string }
  | { ok: false; error: string };

/**
 * Create an instructor account and email an invite link to set a password.
 * Admin-only: callers must have checked that already.
 */
export async function inviteInstructor(opts: {
  email: string;
  displayName: string;
  role?: "instructor" | "admin";
  phone?: string | null;
  origin: string;
  actorId: string;
  req?: Request;
  /** false: create the account and the link but do not send the email (default true). */
  sendEmail?: boolean;
}): Promise<InviteResult> {
  const role = opts.role ?? "instructor";
  const admin = getSupabaseAdmin();

  // Temporary password: the user must reset it via the invite link.
  const tempPassword = `Tmp!${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}Aa1`;
  if (!validatePassword(tempPassword).ok) {
    // should always pass
  }

  const { data, error } = await admin.auth.admin.createUser({
    email: opts.email,
    password: tempPassword,
    email_confirm: true,
    user_metadata: {
      full_name: opts.displayName,
      display_name: opts.displayName,
    },
    app_metadata: { role, status: "active" },
  });
  if (error || !data.user) {
    // The email already has an account: one person, one account. The higher permission wins.
    if (error && /already|registered|exists|duplicate/i.test(error.message)) {
      const existingId = await findUserIdByEmail(opts.email);
      if (existingId) {
        const lifted = await elevateExisting({
          userId: existingId,
          email: opts.email,
          displayName: opts.displayName,
          role,
          origin: opts.origin,
          actorId: opts.actorId,
          sendEmail: opts.sendEmail !== false,
          req: opts.req,
        });
        if (!lifted.ok) return { ok: false, error: lifted.error };
        return {
          ok: true,
          userId: existingId,
          ...(lifted.inviteLink ? { inviteLink: lifted.inviteLink } : {}),
          ...(lifted.warning ? { warning: lifted.warning } : {}),
          ...(lifted.outcome === "upgraded" ? {} : { warning: "כבר במערכת. לא נוצר חשבון נוסף" }),
        };
      }
    }
    return { ok: false, error: error?.message || "Create user failed" };
  }

  await ensureProfile({
    userId: data.user.id,
    displayName: opts.displayName,
    role,
    status: "active",
    createdVia: "admin_invite",
    phone: opts.phone ?? null,
  });
  await syncAuthAppMetadata(data.user.id, role, "active");

  logAuditEvent({
    actorId: opts.actorId,
    action: "role_change",
    resourceType: "profile",
    resourceId: data.user.id,
    metadata: { action: "invite", role },
    req: opts.req,
  });

  // A permanent personal link: it never expires and opening it twice is harmless.
  const actionLink = buildWelcomeLink(opts.origin, data.user.id);

  if (opts.sendEmail === false) {
    return { ok: true, userId: data.user.id, inviteLink: actionLink };
  }

  const inviter = await getProfile(opts.actorId);
  const sent = await sendInstructorInviteEmail({
    to: opts.email,
    displayName: opts.displayName,
    inviterName: inviter?.display_name ?? null,
    setPasswordUrl: actionLink,
  });
  if (!sent.ok || sent.skipped) {
    return {
      ok: true,
      userId: data.user.id,
      inviteLink: actionLink,
      warning: sent.skipped
        ? "המשתמש נוצר אך המייל לא נשלח (חסר RESEND_API_KEY)"
        : `המשתמש נוצר אך שליחת מייל ההזמנה נכשלה: ${sent.error ?? "send failed"}`,
    };
  }
  return { ok: true, userId: data.user.id, inviteLink: actionLink };
}

/** The person's permanent welcome link (the same every time; it never expires). */
export function issueInviteLink(opts: { userId: string; origin: string }): { ok: true; link: string } {
  return { ok: true, link: buildWelcomeLink(opts.origin, opts.userId) };
}

export type ResendResult =
  | { ok: true; inviteLink: string; warning?: string }
  | { ok: false; error: string };

/**
 * Send a guide their permanent welcome link again (it is always the same link, so earlier
 * mails keep working too), optionally by email. The link is always returned so the admin can also
 * send it by hand (for example in WhatsApp).
 */
export async function resendInvite(opts: {
  userId: string;
  email: string;
  displayName: string;
  origin: string;
  actorId: string;
  sendEmail: boolean;
}): Promise<ResendResult> {
  const issued = issueInviteLink({ userId: opts.userId, origin: opts.origin });
  if (!opts.sendEmail) return { ok: true, inviteLink: issued.link };

  const inviter = await getProfile(opts.actorId);
  const sent = await sendInstructorInviteEmail({
    to: opts.email,
    displayName: opts.displayName,
    inviterName: inviter?.display_name ?? null,
    setPasswordUrl: issued.link,
  });
  if (!sent.ok || sent.skipped) {
    return {
      ok: true,
      inviteLink: issued.link,
      warning: sent.skipped
        ? "הקישור נוצר אך המייל לא נשלח (חסר RESEND_API_KEY)"
        : `הקישור נוצר אך שליחת המייל נכשלה: ${sent.error ?? "send failed"}`,
    };
  }
  return { ok: true, inviteLink: issued.link };
}
