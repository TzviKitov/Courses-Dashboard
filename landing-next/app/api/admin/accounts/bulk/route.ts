import { linkedAccounts } from "@/lib/auth/linked-emails";
import { requireAdminApi } from "@/lib/admin/require-admin";
import { inviteInstructor, resendInvite } from "@/lib/admin/invite-instructor";
import { elevateExisting, needsUpgrade } from "@/lib/admin/elevate-account";
import {
  BULK_BATCH_SIZE,
  PROBLEM_LABEL_HE,
  markExisting,
  revalidateRows,
  type BulkRow,
  type ExistingAccount,
} from "@/lib/admin/bulk-guides";
import { getAuthOrigin } from "@/lib/supabase/ssr";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { logAuditEvent } from "@/lib/security/audit";
import { assertRateLimit, RateLimitError, rateLimitResponse } from "@/lib/security/rate-limit";

/**
 * POST /api/admin/accounts/bulk  (admin only)
 *
 * { action: "check",  rows }                         -> which emails already have an account
 * { action: "create", rows, role, sendEmail, confirmAdmin } -> create up to BULK_BATCH_SIZE accounts
 *
 * The browser sends the list in small batches. Every row is validated again here.
 */

/** A batch of rows with sent emails (paused between sends) can take a while. */
export const maxDuration = 60;

type Status =
  | "created"
  | "created_link_only"
  | "created_email_failed"
  | "reinvited"
  | "reinvited_link_only"
  | "upgraded"
  | "upgraded_link_only"
  | "exists"
  | "invalid"
  | "error";

interface RowResult {
  line: number;
  name: string;
  email: string;
  status: Status;
  message?: string;
  /** Personal one-time link: only when the email was not sent (or failed). */
  inviteLink?: string;
}

/** Every account by email, and whether the person ever signed in. */
async function existingAccounts(): Promise<Map<string, ExistingAccount>> {
  const admin = getSupabaseAdmin();
  const accounts = new Map<string, ExistingAccount>();
  const { data: profileRows, error: profileError } = await admin.from("profiles").select("id, role").limit(5000);
  if (profileError) throw profileError;
  const roleById = new Map((profileRows ?? []).map((p) => [p.id as string, p.role as string]));
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    for (const u of data.users) {
      if (u.email) accounts.set(u.email.toLowerCase(), {
        neverSignedIn: !u.last_sign_in_at,
        userId: u.id,
        role: roleById.get(u.id),
      });
    }
    if (data.users.length < 200) break;
  }
  // an invited address that moved to another account counts as that account
  for (const l of await linkedAccounts()) {
    const current = accounts.get(l.email);
    if (current) accounts.set(l.invitedEmail, current);
  }
  return accounts;
}

const ALREADY = /already|registered|exists|duplicate/i;

export async function POST(req: Request) {
  const gate = await requireAdminApi();
  if (!gate.ok) return gate.response;

  let body: {
    action?: string;
    rows?: unknown;
    role?: string;
    sendEmail?: boolean;
    confirmAdmin?: boolean;
    /** Also send a fresh link to people who already have an account but never signed in. */
    reinviteExisting?: boolean;
  };
  try {
    body = await req.json();
  } catch {
    return Response.json({ success: false, error: "Invalid JSON" }, { status: 400 });
  }

  const checked = revalidateRows(body.rows);
  if (checked.error) {
    return Response.json({ success: false, error: checked.error }, { status: 400 });
  }
  const rows = checked.rows;

  if (body.action === "check") {
    try {
      const marked = markExisting(rows, await existingAccounts());
      return Response.json({
        success: true,
        rows: marked.map((r) => ({
          line: r.line,
          name: r.name,
          email: r.email,
          problem: r.problem ?? null,
          exists: r.exists,
          neverSignedIn: r.neverSignedIn,
          existingRole: r.existingRole ?? null,
        })),
      });
    } catch (e) {
      console.error("bulk check failed:", e);
      return Response.json({ success: false, error: "הבדיקה נכשלה" }, { status: 500 });
    }
  }

  if (body.action !== "create") {
    return Response.json({ success: false, error: "Unknown action" }, { status: 400 });
  }
  if (rows.length > BULK_BATCH_SIZE) {
    return Response.json(
      { success: false, error: `עד ${BULK_BATCH_SIZE} שורות בכל בקשה` },
      { status: 400 }
    );
  }

  const role = body.role === "admin" ? "admin" : "instructor";
  if (role === "admin" && body.confirmAdmin !== true) {
    return Response.json(
      { success: false, error: "יצירת מנהלים דורשת אישור מפורש" },
      { status: 400 }
    );
  }
  const sendEmail = body.sendEmail === true;

  try {
    await assertRateLimit({
      bucket: "admin_bulk_invite",
      key: gate.user.id,
      max: 40,
      windowSec: 3600,
    });
  } catch (err) {
    if (err instanceof RateLimitError) return rateLimitResponse(err);
    throw err;
  }

  // Anyone who already has an account (by email) is skipped, whatever the browser says.
  // If the list of accounts cannot be read, nothing is created: better to stop than to duplicate.
  let marked: ReturnType<typeof markExisting<BulkRow>>;
  try {
    marked = markExisting(rows, await existingAccounts());
  } catch (e) {
    console.error("bulk create: could not read existing accounts:", e);
    return Response.json(
      { success: false, error: "לא ניתן לבדוק מי כבר קיים במערכת, לא נוצר דבר. נסו שוב." },
      { status: 500 }
    );
  }

  const origin = getAuthOrigin(req);
  const results: RowResult[] = [];
  for (const row of marked) {
    const base = { line: row.line, name: row.name, email: row.email };
    if (row.problem) {
      results.push({ ...base, status: "invalid", message: PROBLEM_LABEL_HE[row.problem] });
      continue;
    }
    // Already has an account, but a lower permission than the one chosen now: the higher one wins.
    // The account is lifted and the invitation is sent (it is the first one for most of them).
    if (row.exists && row.userId && needsUpgrade(row.existingRole, role)) {
      try {
        const r = await elevateExisting({
          userId: row.userId,
          email: row.email,
          displayName: row.name,
          role,
          origin,
          actorId: gate.user.id,
          sendEmail,
          req,
        });
        if (!r.ok) {
          results.push({ ...base, status: "error", message: r.error });
        } else if (r.warning) {
          results.push({ ...base, status: "created_email_failed", message: r.warning, inviteLink: r.inviteLink });
        } else if (sendEmail) {
          results.push({ ...base, status: "upgraded", message: role === "admin" ? "כבר היה קיים כמדריך/ה. הוגדר/ה מנהל/ת ונשלח מייל הזמנה" : "ההרשאה הוגדלה ונשלח מייל הזמנה" });
        } else {
          results.push({ ...base, status: "upgraded_link_only", message: "ההרשאה הוגדלה. הקישור האישי מוכן לשליחה", inviteLink: r.inviteLink });
        }
      } catch (e) {
        console.error("bulk upgrade row failed:", e);
        results.push({ ...base, status: "error", message: "שגיאה לא צפויה" });
      }
      if (sendEmail) await new Promise((res) => setTimeout(res, 600));
      continue;
    }
    if (row.exists && row.existingRole === "admin" && role !== "admin") {
      results.push({ ...base, status: "exists", message: "כבר מנהל/ת במערכת. ההרשאה העליונה נשארת" });
      continue;
    }
    if (row.exists && row.neverSignedIn && row.userId && body.reinviteExisting === true) {
      const r = await resendInvite({
        userId: row.userId,
        email: row.email,
        displayName: row.name,
        origin,
        actorId: gate.user.id,
        sendEmail,
      });
      if (!r.ok) {
        results.push({ ...base, status: "error", message: r.error });
      } else if (r.warning) {
        results.push({ ...base, status: "created_email_failed", message: r.warning, inviteLink: r.inviteLink });
      } else if (sendEmail) {
        results.push({ ...base, status: "reinvited", message: "הקישור האישי נשלח שוב" });
      } else {
        results.push({ ...base, status: "reinvited_link_only", message: "הקישור האישי מוכן לשליחה", inviteLink: r.inviteLink });
      }
      if (sendEmail) await new Promise((res) => setTimeout(res, 600));
      continue;
    }
    if (row.exists) {
      results.push({
        ...base,
        status: "exists",
        message: row.neverSignedIn
          ? "כבר במערכת ועדיין לא נכנס/ה. לא נוסף שוב"
          : "כבר במערכת. לא נוסף שוב",
      });
      continue;
    }
    try {
      const r = await inviteInstructor({
        email: row.email,
        displayName: row.name,
        role,
        phone: null,
        origin,
        actorId: gate.user.id,
        req,
        sendEmail,
      });
      if (!r.ok) {
        results.push(
          ALREADY.test(r.error)
            ? { ...base, status: "exists", message: "כבר במערכת. לא נוסף שוב" }
            : { ...base, status: "error", message: r.error }
        );
      } else if (r.warning) {
        results.push({ ...base, status: "created_email_failed", message: r.warning, inviteLink: r.inviteLink });
      } else if (!sendEmail) {
        results.push({ ...base, status: "created_link_only", inviteLink: r.inviteLink });
      } else {
        results.push({ ...base, status: "created" });
      }
      if (sendEmail) await new Promise((r) => setTimeout(r, 600));
    } catch (e) {
      console.error("bulk invite row failed:", e);
      results.push({ ...base, status: "error", message: "שגיאה לא צפויה" });
    }
  }

  const count = (s: Status) => results.filter((r) => r.status === s).length;
  logAuditEvent({
    actorId: gate.user.id,
    action: "role_change",
    resourceType: "profile",
    metadata: {
      action: "bulk_invite_batch",
      role,
      sendEmail,
      rows: results.length,
      created: count("created") + count("created_link_only") + count("created_email_failed"),
      reinvited: count("reinvited") + count("reinvited_link_only"),
      upgraded: count("upgraded") + count("upgraded_link_only"),
      exists: count("exists"),
      failed: count("error") + count("invalid"),
    },
    req,
  });

  return Response.json({ success: true, results });
}
