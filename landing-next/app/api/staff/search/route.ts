import { isAdmin, isPendingInstructor } from "@/lib/auth/admin";
import { getUserRole } from "@/lib/auth/types";
import { assertRateLimit, RateLimitError, rateLimitResponse } from "@/lib/security/rate-limit";
import { searchStaff } from "@/lib/staff/search";
import { getCurrentUser } from "@/lib/supabase/ssr";
import { isSupabaseDbEnabled } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** Suggestions of existing guides for the co-guide invitation (staff only; name and email only). */
export async function GET(req: Request) {
  if (!isSupabaseDbEnabled()) return Response.json({ success: true, items: [] });
  const user = await getCurrentUser();
  if (!user) return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  const role = getUserRole(user);
  const staff = isAdmin(user) || (role === "instructor" && !isPendingInstructor(user));
  if (!staff) return Response.json({ success: false, error: "Forbidden" }, { status: 403 });

  try {
    await assertRateLimit({ bucket: "staff-search", key: user.id, max: 120, windowSec: 600 });
  } catch (err) {
    if (err instanceof RateLimitError) return rateLimitResponse(err);
    throw err;
  }

  const q = new URL(req.url).searchParams.get("q") ?? "";
  try {
    const items = await searchStaff(q.slice(0, 60), user.id);
    return Response.json({ success: true, items }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("staff search failed:", error);
    return Response.json({ success: false, error: "לא ניתן לחפש כרגע" }, { status: 500 });
  }
}
