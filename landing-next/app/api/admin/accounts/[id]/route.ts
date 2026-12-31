import { logAuditEvent } from "@/lib/security/audit";
import { requireAdminApi } from "@/lib/admin/require-admin";
import { sendInstructorApprovedEmail } from "@/lib/email/auth-emails";
import { getProfile, updateProfile } from "@/lib/auth/profiles";
import { getAuthOrigin } from "@/lib/supabase/ssr";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { resendInvite } from "@/lib/admin/invite-instructor";
import { assertRateLimit, RateLimitError, rateLimitResponse } from "@/lib/security/rate-limit";

type Action =
  | "approve"
  | "disable"
  | "enable"
  | "make_admin"
  | "make_instructor"
  | "grant_learners_access"
  | "deny_learners_access"
  | "patch_caps"
  | "resend_invite"
  | "delete";

export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  const gate = await requireAdminApi();
  if (!gate.ok) return gate.response;

  const { id } = await ctx.params;
  let body: {
    action?: Action;
    extraEmail?: string;
    sendEmail?: boolean;
    can_export_registrants?: boolean;
    can_view_sensitive_notes?: boolean;
    can_export_sensitive_notes?: boolean;
  };
  try {
    body = await req.json();
  } catch {
    return Response.json({ success: false, error: "Invalid JSON" }, { status: 400 });
  }

  const action = body.action;
  if (!action) {
    return Response.json({ success: false, error: "action required" }, { status: 400 });
  }

  const profile = await getProfile(id);
  if (!profile) {
    return Response.json({ success: false, error: "Not found" }, { status: 404 });
  }

  const admin = getSupabaseAdmin();
  const origin = getAuthOrigin(req);
  const audit = (actionName: string, extra?: Record<string, unknown>) => {
    logAuditEvent({
      actorId: gate.user.id,
      action: actionName === "delete" ? "delete_resource" : "role_change",
      resourceType: "profile",
      resourceId: id,
      metadata: { action: actionName, ...extra },
      req,
    });
  };

  if (action === "approve") {
    await updateProfile(id, { status: "active", role: "instructor" });
    audit("approve");
    const { data } = await admin.auth.admin.getUserById(id);
    const email = data.user?.email;
    if (email) {
      const sent = await sendInstructorApprovedEmail({
        to: email,
        displayName: profile.display_name,
        loginUrl: `${origin}/auth/login`,
        extraTo: body.extraEmail,
      });
      if (!sent.ok || sent.skipped) {
        return Response.json({
          success: true,
          warning: sent.skipped
            ? "המדריך אושר אך המייל לא נשלח (חסר RESEND_API_KEY)"
            : `המדריך אושר אך שליחת המייל נכשלה: ${sent.error ?? "send failed"}`,
        });
      }
    }
    return Response.json({ success: true });
  }

  if (action === "resend_invite") {
    if (profile.role === "student") {
      return Response.json({ success: false, error: "זה חשבון נער, לא מדריך" }, { status: 400 });
    }
    try {
      await assertRateLimit({ bucket: "admin_resend_invite", key: gate.user.id, max: 60, windowSec: 3600 });
    } catch (err) {
      if (err instanceof RateLimitError) return rateLimitResponse(err);
      throw err;
    }
    const { data } = await admin.auth.admin.getUserById(id);
    const email = data.user?.email;
    if (!email) {
      return Response.json({ success: false, error: "לחשבון אין כתובת מייל" }, { status: 400 });
    }
    const result = await resendInvite({
      userId: id,
      email,
      displayName: profile.display_name || email.split("@")[0],
      origin,
      actorId: gate.user.id,
      sendEmail: body.sendEmail === true,
    });
    if (!result.ok) {
      return Response.json({ success: false, error: result.error }, { status: 400 });
    }
    audit("resend_invite", { sentEmail: body.sendEmail === true });
    return Response.json({
      success: true,
      inviteLink: result.inviteLink,
      ...(result.warning ? { warning: result.warning } : {}),
    });
  }

  if (action === "disable") {
    await updateProfile(id, { status: "disabled" });
    try {
      await admin.auth.admin.signOut(id, "global");
    } catch (err) {
      console.error("[accounts] signOut on disable:", err);
    }
    audit("disable");
    return Response.json({ success: true });
  }

  if (action === "enable") {
    await updateProfile(id, { status: "active" });
    audit("enable");
    return Response.json({ success: true });
  }

  if (action === "make_admin") {
    await updateProfile(id, {
      role: "admin",
      status: "active",
      can_view_sensitive_notes: false,
      can_export_sensitive_notes: false,
    });
    audit("make_admin");
    return Response.json({ success: true });
  }

  if (action === "make_instructor") {
    await updateProfile(id, { role: "instructor", status: "active" });
    audit("make_instructor");
    return Response.json({ success: true });
  }

  if (action === "grant_learners_access") {
    await updateProfile(id, {
      can_view_all_learners: true,
      requested_all_learners_at: null,
    });
    audit("grant_learners_access");
    return Response.json({ success: true });
  }

  if (action === "deny_learners_access") {
    await updateProfile(id, {
      can_view_all_learners: false,
      requested_all_learners_at: null,
    });
    audit("deny_learners_access");
    return Response.json({ success: true });
  }

  if (action === "patch_caps") {
    await updateProfile(id, {
      can_export_registrants: Boolean(body.can_export_registrants),
      can_view_sensitive_notes: Boolean(body.can_view_sensitive_notes),
      can_export_sensitive_notes: Boolean(body.can_export_sensitive_notes),
    });
    audit("patch_caps", {
      can_export_registrants: Boolean(body.can_export_registrants),
      can_view_sensitive_notes: Boolean(body.can_view_sensitive_notes),
      can_export_sensitive_notes: Boolean(body.can_export_sensitive_notes),
    });
    return Response.json({ success: true });
  }

  if (action === "delete") {
    // Transfer landings to acting admin
    await admin
      .from("landings")
      .update({ owner_id: gate.user.id })
      .eq("owner_id", id);

    await admin.from("landing_instructors").delete().eq("user_id", id);

    const { error } = await admin.auth.admin.deleteUser(id);
    if (error) {
      return Response.json(
        { success: false, error: error.message },
        { status: 400 }
      );
    }
    // profiles cascades from auth.users
    audit("delete");
    return Response.json({ success: true });
  }

  return Response.json({ success: false, error: "Unknown action" }, { status: 400 });
}
