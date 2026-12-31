import { readWelcomeToken } from "@/lib/auth/welcome-token";
import { buildSafeRecoveryLink } from "@/lib/auth/safe-link";
import { sendPasswordResetEmail } from "@/lib/email/auth-emails";
import { assertRateLimit, RateLimitError, rateLimitResponse } from "@/lib/security/rate-limit";
import { getAuthOrigin } from "@/lib/supabase/ssr";
import { getSupabaseAdmin, isSupabaseDbEnabled } from "@/lib/supabase/server";

/**
 * Actions behind the permanent welcome link (/auth/welcome).
 *  - start:  the person never signed in yet -> hand back a fresh one-time token to set a password.
 *  - resend: anyone with the link -> mail a fresh password link to the account's own address.
 * The link itself is never "used up"; only these actions create short-lived tokens.
 */
export async function POST(req: Request) {
  let body: { t?: string; action?: string };
  try {
    body = await req.json();
  } catch {
    return Response.json({ success: false, error: "Invalid JSON" }, { status: 400 });
  }
  if (!isSupabaseDbEnabled()) {
    return Response.json({ success: false, error: "שירות לא זמין" }, { status: 503 });
  }
  const userId = readWelcomeToken(body.t);
  if (!userId) {
    return Response.json({ success: false, error: "הקישור לא תקין" }, { status: 400 });
  }

  try {
    await assertRateLimit({ bucket: "welcome-link", key: userId, max: 10, windowSec: 15 * 60 });
  } catch (err) {
    if (err instanceof RateLimitError) return rateLimitResponse(err);
    throw err;
  }

  const admin = getSupabaseAdmin();
  const { data } = await admin.auth.admin.getUserById(userId);
  const user = data.user;
  if (!user?.email) {
    return Response.json({ success: false, error: "החשבון לא נמצא" }, { status: 404 });
  }
  // The invitation moved to another account: this one is closed.
  if (user.app_metadata?.status === "disabled") {
    return Response.json({ success: false, state: "signed_in" }, { status: 409 });
  }
  const origin = getAuthOrigin(req);

  const { data: linkData, error } = await admin.auth.admin.generateLink({
    type: "recovery",
    email: user.email,
    options: { redirectTo: `${origin}/auth/set-password` },
  });
  if (error || !linkData) {
    console.error("welcome generateLink failed:", error);
    return Response.json({ success: false, error: "משהו השתבש, נסו שוב" }, { status: 500 });
  }

  if (body.action === "start") {
    // Someone who opened the link and left before saving a password may come back to it.
    if (user.last_sign_in_at && user.user_metadata?.needs_password !== true) {
      return Response.json({ success: false, state: "signed_in" }, { status: 409 });
    }
    await admin.auth.admin.updateUserById(userId, {
      user_metadata: { ...user.user_metadata, needs_password: true },
    });
    return Response.json({ success: true, tokenHash: linkData.properties?.hashed_token ?? null });
  }

  if (body.action === "resend") {
    const link = buildSafeRecoveryLink(origin, linkData, body.t);
    if (link) await sendPasswordResetEmail({ to: user.email, setPasswordUrl: link });
    return Response.json({ success: true });
  }

  return Response.json({ success: false, error: "Unknown action" }, { status: 400 });
}
