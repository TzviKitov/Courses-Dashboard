import { NextResponse } from "next/server";
import { sanitizeRedirectPath } from "@/lib/auth/guards";
import {
  ensureProfile,
  getProfile,
  isEmailOnInstructorAllowlist,
  updateProfile,
} from "@/lib/auth/profiles";
import { notifyAdminsOfInstructorRequest } from "@/lib/email/admin-notify";
import {
  createSupabaseRouteHandlerClient,
  getAuthOrigin,
} from "@/lib/supabase/ssr";

/**
 * OAuth callback: exchange code, apply intent (instructor/student/login/link), redirect.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const intent = url.searchParams.get("intent") || "login";
  const redirect = sanitizeRedirectPath(
    url.searchParams.get("redirect") || "/dashboard"
  );
  const origin = getAuthOrigin(req);

  if (!code) {
    // The provider (for example Microsoft) can send the person back with an error instead of a code,
    // such as "admin approval required" or "no email from the provider". Say so instead of
    // silently landing on the home page.
    const providerError = url.searchParams.get("error_description") || url.searchParams.get("error");
    if (providerError) {
      const code2 = url.searchParams.get("error_code") || url.searchParams.get("error") || "provider_error";
      console.error("OAuth provider returned an error:", providerError);
      const res = NextResponse.redirect(
        `${origin}/auth/login?error=${encodeURIComponent("הכניסה לא הושלמה: " + providerError.slice(0, 200))}&why=${encodeURIComponent(code2.slice(0, 60))}`
      );
      res.headers.set("Cache-Control", "private, no-store");
      return res;
    }
    return NextResponse.redirect(`${origin}${redirect}`);
  }

  let response = NextResponse.redirect(`${origin}${redirect}`);
  response.headers.set("Cache-Control", "private, no-store");

  const supabase = await createSupabaseRouteHandlerClient(response, url.searchParams.get("fs"));
  const { data: sessionData, error } =
    await supabase.auth.exchangeCodeForSession(code);

  if (error || !sessionData.user) {
    console.error("OAuth exchange failed:", error);
    // The callback ran twice (a reload, or the browser opened it again): the first run already
    // signed the person in, so carry on instead of showing an error.
    const { data: current } = await supabase.auth.getUser();
    if (current.user) {
      return response;
    }
    response = NextResponse.redirect(
      `${origin}/auth/login?error=${encodeURIComponent("הכניסה עם Google או Microsoft לא הושלמה. נסו שוב, ואם זה חוזר, היכנסו עם מייל וסיסמה.")}&why=${encodeURIComponent(error?.name || error?.message?.slice(0, 40) || "unknown")}`
    );
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }

  const user = sessionData.user;
  const email = (user.email || "").toLowerCase();
  const provider =
    user.app_metadata?.provider === "azure"
      ? "azure"
      : user.app_metadata?.provider === "google"
        ? "google"
        : (user.app_metadata?.provider as string) || "google";
  const displayName =
    (user.user_metadata?.full_name as string | undefined) ||
    (user.user_metadata?.name as string | undefined) ||
    email.split("@")[0] ||
    null;

  // identities may list azure as "azure"
  const isAzure =
    provider === "azure" ||
    user.identities?.some((i) => i.provider === "azure");
  const isGoogle =
    provider === "google" ||
    user.identities?.some((i) => i.provider === "google");

  try {
    const existing = await getProfile(user.id);
    const signupIntentInstructor =
      intent === "instructor_signup" ||
      user.user_metadata?.signup_intent === "instructor";

    // Email-password confirm link (or return after verify) for instructor self-signup
    if (signupIntentInstructor && intent !== "instructor" && intent !== "student") {
      if (
        existing &&
        (existing.role === "admin" ||
          (existing.role === "instructor" && existing.status === "active"))
      ) {
        response = NextResponse.redirect(`${origin}/dashboard/my`);
        response.headers.set("Cache-Control", "private, no-store");
        return response;
      }
      if (!existing) {
        await ensureProfile({
          userId: user.id,
          displayName,
          role: "instructor",
          status: "pending",
          createdVia: "email",
        });
        await notifyAdminsOfInstructorRequest({ email, displayName, via: "email" });
      } else if (existing.role === "student") {
        await updateProfile(user.id, {
          role: "instructor",
          status: "pending",
          display_name: existing.display_name || displayName,
        });
        await notifyAdminsOfInstructorRequest({ email, displayName, via: "email" });
      }
      response = NextResponse.redirect(`${origin}/auth/pending`);
      response.headers.set("Cache-Control", "private, no-store");
      return response;
    }

    if (intent === "instructor") {
      if (isAzure && email && (await isEmailOnInstructorAllowlist(email))) {
        if (existing) {
          await updateProfile(user.id, {
            role: existing.role === "admin" ? "admin" : "instructor",
            status: "active",
            display_name: existing.display_name || displayName,
            created_via: existing.created_via || "azure",
          });
        } else {
          await ensureProfile({
            userId: user.id,
            displayName,
            role: "instructor",
            status: "active",
            createdVia: "azure",
          });
        }
        response = NextResponse.redirect(`${origin}/dashboard/my`);
        response.headers.set("Cache-Control", "private, no-store");
        return response;
      }

      if (isGoogle) {
        // Google does not create new instructors — must already exist / be approved
        if (
          existing &&
          (existing.role === "instructor" || existing.role === "admin") &&
          existing.status === "active"
        ) {
          response = NextResponse.redirect(`${origin}${redirect}`);
          response.headers.set("Cache-Control", "private, no-store");
          return response;
        }
        response = NextResponse.redirect(
          `${origin}/auth/register?error=${encodeURIComponent(
            "Google אינו פותח הרשמת מדריך. הירשם במייל או Microsoft, או בקש הזמנה ממנהל."
          )}`
        );
        response.headers.set("Cache-Control", "private, no-store");
        return response;
      }

      // Azure but not on allowlist: open a pending request for admin approval
      if (isAzure) {
        if (
          existing &&
          (existing.role === "admin" ||
            (existing.role === "instructor" && existing.status === "active"))
        ) {
          response = NextResponse.redirect(`${origin}/dashboard/my`);
        } else {
          if (!existing) {
            await ensureProfile({
              userId: user.id,
              displayName,
              role: "instructor",
              status: "pending",
              createdVia: "azure",
            });
            await notifyAdminsOfInstructorRequest({
              email,
              displayName,
              via: "azure",
            });
          } else if (existing.role === "student") {
            await updateProfile(user.id, {
              role: "instructor",
              status: "pending",
              display_name: existing.display_name || displayName,
            });
            await notifyAdminsOfInstructorRequest({
              email,
              displayName,
              via: "azure",
            });
          }
          response = NextResponse.redirect(`${origin}/auth/pending`);
        }
        response.headers.set("Cache-Control", "private, no-store");
        return response;
      }
    }

    if (intent === "student") {
      await ensureProfile({
        userId: user.id,
        displayName,
        role: "student",
        status: "active",
        createdVia: isAzure ? "azure" : isGoogle ? "google" : "email",
        preserveElevatedRole: true,
      });
      response = NextResponse.redirect(`${origin}${redirect}`);
      response.headers.set("Cache-Control", "private, no-store");
      return response;
    }

    // login / link — ensure profile for legacy users
    if (!existing) {
      // First-time Google/Azure login without intent: treat as student unless allowlisted instructor
      if (isAzure && email && (await isEmailOnInstructorAllowlist(email))) {
        await ensureProfile({
          userId: user.id,
          displayName,
          role: "instructor",
          status: "active",
          createdVia: "azure",
        });
        response = NextResponse.redirect(`${origin}/dashboard/my`);
        response.headers.set("Cache-Control", "private, no-store");
        return response;
      }
      await ensureProfile({
        userId: user.id,
        displayName,
        role: "student",
        status: "active",
        createdVia: isAzure ? "azure" : "google",
      });
    } else if (existing.status === "pending") {
      response = NextResponse.redirect(`${origin}/auth/pending`);
      response.headers.set("Cache-Control", "private, no-store");
      return response;
    }
  } catch (e) {
    console.error("OAuth post-callback profile handling failed:", e);
  }

  return response;
}
