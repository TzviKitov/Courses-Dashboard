import { isAdmin } from "@/lib/auth/admin";
import { listTrash } from "@/lib/landings/trash";
import { getCurrentUser } from "@/lib/supabase/ssr";
import { isSupabaseDbEnabled } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** Activities deleted in the last 30 days that the signed-in guide may restore (admins: all). */
export async function GET() {
  if (!isSupabaseDbEnabled()) return Response.json({ success: true, items: [] });
  const user = await getCurrentUser();
  if (!user) return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  try {
    const items = await listTrash(user.id, isAdmin(user));
    return Response.json({ success: true, items }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("trash list failed:", error);
    return Response.json({ success: false, error: "לא ניתן לטעון את הרשימה" }, { status: 500 });
  }
}
