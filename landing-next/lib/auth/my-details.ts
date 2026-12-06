import type { User } from "@supabase/supabase-js";
import { getProfile, updateProfile } from "@/lib/auth/profiles";
import { getSupabaseAdmin } from "@/lib/supabase/server";

/**
 * A guide's personal details, asked once and then filled in by itself on every new activity:
 * name and phone live in the profile; job title and contact email live in the account's
 * metadata (no database change needed).
 */
export interface MyDetails {
  displayName: string;
  phone: string;
  jobTitle: string;
  contactEmail: string;
}

const MAX = { displayName: 80, phone: 30, jobTitle: 80, contactEmail: 120 };

function clean(value: unknown, max: number): string {
  return typeof value === "string" ? value.replace(/[\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";
}

/** Keep only what is valid: a bad email or a phone with no digits becomes empty. */
export function cleanMyDetails(raw: Partial<Record<keyof MyDetails, unknown>>): MyDetails {
  const email = clean(raw.contactEmail, MAX.contactEmail);
  const phone = clean(raw.phone, MAX.phone);
  return {
    displayName: clean(raw.displayName, MAX.displayName),
    phone: phone.replace(/\D/g, "").length >= 7 ? phone : "",
    jobTitle: clean(raw.jobTitle, MAX.jobTitle),
    contactEmail: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "",
  };
}

export async function getMyDetails(user: User): Promise<MyDetails> {
  const profile = await getProfile(user.id);
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  return cleanMyDetails({
    displayName: profile?.display_name ?? "",
    phone: profile?.phone ?? "",
    jobTitle: meta.job_title,
    contactEmail: meta.contact_email ?? user.email ?? "",
  });
}

export async function saveMyDetails(user: User, details: MyDetails): Promise<void> {
  await updateProfile(user.id, {
    display_name: details.displayName || null,
    phone: details.phone || null,
  });
  await getSupabaseAdmin().auth.admin.updateUserById(user.id, {
    user_metadata: { ...(user.user_metadata ?? {}), job_title: details.jobTitle, contact_email: details.contactEmail },
  });
}

/**
 * After a guide creates an activity: remember the details they typed, but only where nothing is
 * saved yet. What they saved on purpose is never overwritten.
 */
export async function rememberDetailsIfBlank(
  user: User,
  typed: { name?: string; role?: string; phone?: string; email?: string }
): Promise<void> {
  try {
    const have = await getMyDetails(user);
    const typedClean = cleanMyDetails({
      displayName: typed.name,
      phone: typed.phone,
      jobTitle: typed.role,
      contactEmail: typed.email,
    });
    const merged: MyDetails = {
      displayName: have.displayName || typedClean.displayName,
      phone: have.phone || typedClean.phone,
      jobTitle: have.jobTitle || typedClean.jobTitle,
      contactEmail: have.contactEmail || typedClean.contactEmail,
    };
    if (JSON.stringify(merged) !== JSON.stringify(have)) await saveMyDetails(user, merged);
  } catch (error) {
    console.warn("Could not remember the guide's details:", error);
  }
}
