import { canCreateCourses, userCanManageLanding } from "@/lib/auth/admin";
import { draftFromLanding, type ReopenSource } from "@/lib/landings/reopen";
import { getSupabaseAdmin, isSupabaseDbEnabled } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/supabase/ssr";

/**
 * GET /api/landings/[id]/draft
 * The create wizard's draft for opening this activity again. Reads only; nothing changes.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!isSupabaseDbEnabled()) {
    return Response.json({ success: false, error: "נדרש Supabase" }, { status: 503 });
  }
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const { data } = await getSupabaseAdmin()
    .from("landings")
    .select("id, owner_id, course, assets, theme, form, price, is_public")
    .eq("id", id)
    .maybeSingle();
  if (!data) {
    return Response.json({ success: false, error: "המענה לא נמצא" }, { status: 404 });
  }
  if (!canCreateCourses(user) || !(await userCanManageLanding(user, id, data.owner_id))) {
    return Response.json({ success: false, error: "אין הרשאה" }, { status: 403 });
  }

  return Response.json({ success: true, draft: draftFromLanding(data as ReopenSource) });
}
