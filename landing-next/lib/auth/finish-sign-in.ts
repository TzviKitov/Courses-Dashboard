import type { User } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { claimInvite } from "@/lib/auth/claim-invite";
import {
  ensureProfile,
  getProfile,
  isEmailOnInstructorAllowlist,
  updateProfile,
} from "@/lib/auth/profiles";
import { notifyAdminsOfInstructorRequest } from "@/lib/email/admin-notify";

/**
 * After an OAuth sign-in (Supabase's own flow or the direct Google flow): apply the intent
 * (instructor / student / login / link), make sure there is a profile, and say where to go.
 * Returns the full URL to redirect to. Moved here unchanged from /auth/callback so both
 * sign-in routes behave the same.
 */
export async function finishOAuthSignIn(opts: {
  user: User;
  intent: string;
  /** Already sanitized path, such as /dashboard. */
  redirect: string;
  origin: string;
  /** Welcome-link token, when the person chose Google from their invitation. */
  invite?: string | null;
}): Promise<string> {
  const { user, intent, redirect, origin, invite } = opts;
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
    if (invite && isGoogle && (await claimInvite(invite, user))) return `${origin}/dashboard/my`;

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
        return `${origin}/dashboard/my`;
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
      return `${origin}/auth/pending`;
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
        return `${origin}/dashboard/my`;
      }

      if (isGoogle) {
        // Google does not create new instructors — must already exist / be approved
        if (
          existing &&
          (existing.role === "instructor" || existing.role === "admin") &&
          existing.status === "active"
        ) {
          return `${origin}${redirect}`;
        }
        // Signed in, but not a guide: that page lets them ask for approval.
        return `${origin}/auth/pending`;
      }

      // Azure but not on allowlist: open a pending request for admin approval
      if (isAzure) {
        if (
          existing &&
          (existing.role === "admin" ||
            (existing.role === "instructor" && existing.status === "active"))
        ) {
          return `${origin}/dashboard/my`;
        }
        if (!existing) {
          await ensureProfile({
            userId: user.id,
            displayName,
            role: "instructor",
            status: "pending",
            createdVia: "azure",
          });
          await notifyAdminsOfInstructorRequest({ email, displayName, via: "azure" });
        } else if (existing.role === "student") {
          await updateProfile(user.id, {
            role: "instructor",
            status: "pending",
            display_name: existing.display_name || displayName,
          });
          await notifyAdminsOfInstructorRequest({ email, displayName, via: "azure" });
        }
        return `${origin}/auth/pending`;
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
      return `${origin}${redirect}`;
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
        return `${origin}/dashboard/my`;
      }
      await ensureProfile({
        userId: user.id,
        displayName,
        role: "student",
        status: "active",
        createdVia: isAzure ? "azure" : "google",
      });
    } else if (existing.status === "pending") {
      return `${origin}/auth/pending`;
    }
  } catch (e) {
    console.error("OAuth post-callback profile handling failed:", e);
  }

  return `${origin}${redirect}`;
}

/**
 * A redirect to `dest` that carries the session cookies the Supabase client wrote on `from`.
 * Same no-store header as every sign-in response.
 */
export function redirectKeepingCookies(dest: string, from: NextResponse, status?: 303): NextResponse {
  const out = NextResponse.redirect(dest, status);
  for (const c of from.cookies.getAll()) out.cookies.set(c);
  out.headers.set("Cache-Control", "private, no-store");
  return out;
}
