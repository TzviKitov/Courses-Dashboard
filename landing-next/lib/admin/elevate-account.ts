import { ensureProfile, getProfile, syncAuthAppMetadata, updateProfile } from "@/lib/auth/profiles";
import { buildWelcomeLink } from "@/lib/auth/welcome-token";
import { sendInstructorInviteEmail } from "@/lib/email/auth-emails";
import { logAuditEvent } from "@/lib/security/audit";

/**
 * One person, one account: inviting an email that already has an account never creates a second
 * one. The higher permission wins (admin > instructor > student): a lower role never replaces a
 * higher one, and a higher one lifts the account and sends the invitation again, with the
 * person's permanent personal link.
 */

export type ElevatableRole = "instructor" | "admin";

const RANK: Record<string, number> = { student: 0, instructor: 1, admin: 2 };

export function roleRank(role: string | null | undefined): number {
  return RANK[role ?? ""] ?? 0;
}

/** True when `wanted` is higher than what the account already has. */
export function needsUpgrade(existingRole: string | null | undefined, wanted: ElevatableRole): boolean {
  return roleRank(wanted) > roleRank(existingRole);
}

export type ElevateResult =
  | {
      ok: true;
      /** upgraded: lifted to the new role; kept_higher: already higher, left as is; same: already that role */
      outcome: "upgraded" | "kept_higher" | "same";
      role: string;
      inviteLink?: string;
      warning?: string;
    }
  | { ok: false; error: string };

export async function elevateExisting(opts: {
  userId: string;
  email: string;
  displayName: string;
  role: ElevatableRole;
  origin: string;
  actorId: string;
  sendEmail: boolean;
  thanks?: boolean;
  req?: Request;
}): Promise<ElevateResult> {
  const profile = await getProfile(opts.userId);
  const current = profile?.role ?? "student";

  if (!needsUpgrade(current, opts.role)) {
    return { ok: true, outcome: roleRank(current) > roleRank(opts.role) ? "kept_higher" : "same", role: current };
  }

  // A sign-up that stopped half way has an account but no profile yet: create it.
  const updated = profile
    ? await updateProfile(opts.userId, {
        role: opts.role,
        status: "active",
        ...(opts.role === "admin" ? { can_view_sensitive_notes: false, can_export_sensitive_notes: false } : {}),
      })
    : await ensureProfile({
        userId: opts.userId,
        displayName: opts.displayName,
        role: opts.role,
        status: "active",
        createdVia: "admin_invite",
      });
  if (!updated) return { ok: false, error: "עדכון ההרשאה נכשל" };
  await syncAuthAppMetadata(opts.userId, opts.role, "active");

  logAuditEvent({
    actorId: opts.actorId,
    action: "role_change",
    resourceType: "profile",
    resourceId: opts.userId,
    metadata: { action: "upgrade_existing", from: current, to: opts.role },
    req: opts.req,
  });

  const link = buildWelcomeLink(opts.origin, opts.userId);
  if (!opts.sendEmail) return { ok: true, outcome: "upgraded", role: opts.role, inviteLink: link };

  const sent = await sendInstructorInviteEmail({
    to: opts.email,
    displayName: opts.displayName,
    inviterName: null,
    setPasswordUrl: link,
    role: opts.role,
    thanks: opts.thanks,
  });
  if (!sent.ok || sent.skipped) {
    return {
      ok: true,
      outcome: "upgraded",
      role: opts.role,
      inviteLink: link,
      warning: sent.skipped
        ? "ההרשאה עודכנה אך המייל לא נשלח (חסר RESEND_API_KEY)"
        : `ההרשאה עודכנה אך שליחת המייל נכשלה: ${sent.error ?? "send failed"}`,
    };
  }
  return { ok: true, outcome: "upgraded", role: opts.role };
}
