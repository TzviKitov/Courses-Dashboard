import type { User } from "@supabase/supabase-js";
import { isAdmin, userCanManageLanding } from "@/lib/auth/admin";
import { getProfile, listLandingInstructorIds } from "@/lib/auth/profiles";
import { getCurrentUser } from "@/lib/supabase/ssr";
import { getSupabaseAdmin, isSupabaseDbEnabled } from "@/lib/supabase/server";

const fail = (status: number, error: string) => ({ error: Response.json({ success: false, error }, { status }) }) as const;

/**
 * What was said in an interview is personal: the activity's own guides, and an admin only with
 * the sensitive-notes permission.
 */
export async function canSeeInterviewAnswers(user: User, landingId: string, ownerId: string | null): Promise<boolean> {
  if (ownerId === user.id || (await listLandingInstructorIds(landingId)).includes(user.id)) return true;
  return isAdmin(user) && Boolean((await getProfile(user.id))?.can_view_sensitive_notes);
}

/** Who may work with an activity's interviews: its guide, co-guides and admins. */
export async function authorizeInterviews(id: string) {
  if (!isSupabaseDbEnabled()) return fail(503, "שירות לא זמין");
  const user = await getCurrentUser();
  if (!user) return fail(401, "Unauthorized");
  const admin = getSupabaseAdmin();
  const { data: landing } = await admin.from("landings").select("owner_id, form, course").eq("id", id).maybeSingle();
  if (!landing) return fail(404, "Not found");
  if (!(await userCanManageLanding(user, id, landing.owner_id))) return fail(403, "Forbidden");

  return { admin, landing, user, canSeeAnswers: await canSeeInterviewAnswers(user, id, landing.owner_id) } as const;
}
