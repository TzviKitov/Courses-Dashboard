import { findUserIdByEmail } from "@/lib/admin/invite-instructor";
import { buildWelcomeLink } from "@/lib/auth/welcome-token";
import { getProfile } from "@/lib/auth/profiles";
import { sendWelcomeLinkEmail } from "@/lib/email/auth-emails";
import { clientIpFromRequest } from "@/lib/security/request-meta";
import { assertRateLimit, RateLimitError, rateLimitResponse } from "@/lib/security/rate-limit";
import { getAuthOrigin } from "@/lib/supabase/ssr";
import { isSupabaseDbEnabled } from "@/lib/supabase/server";

/**
 * An old one-time link (/auth/accept) no longer works: the person types their email and gets their
 * permanent personal link (/auth/welcome) by mail, to the account's own address only.
 * Always answers success so it cannot be used to find out which emails have an account.
 */
export async function POST(req: Request) {
  let body: { email?: string };
  try {
    body = await req.json();
  } catch {
    return Response.json({ success: false, error: "Invalid JSON" }, { status: 400 });
  }
  const email = body.email?.trim().toLowerCase();
  if (!email || !email.includes("@")) {
    return Response.json({ success: false, error: "נדרש אימייל תקין" }, { status: 400 });
  }
  if (!isSupabaseDbEnabled()) {
    return Response.json({ success: false, error: "שירות לא זמין" }, { status: 503 });
  }

  try {
    await assertRateLimit({
      bucket: "accept-recover",
      key: `${email}:${clientIpFromRequest(req)}`,
      max: 5,
      windowSec: 15 * 60,
    });
  } catch (err) {
    if (err instanceof RateLimitError) return rateLimitResponse(err);
    throw err;
  }

  try {
    const userId = await findUserIdByEmail(email);
    if (userId) {
      const profile = await getProfile(userId);
      await sendWelcomeLinkEmail({
        to: email,
        displayName: profile?.display_name ?? null,
        welcomeUrl: buildWelcomeLink(getAuthOrigin(req), userId),
      });
    }
  } catch (err) {
    console.error("accept-recover failed:", err);
  }
  return Response.json({ success: true });
}
