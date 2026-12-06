import { isAdmin } from "@/lib/auth/admin";
import { restoreLanding } from "@/lib/landings/trash";
import { getCurrentUser } from "@/lib/supabase/ssr";
import { isSupabaseDbEnabled } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!isSupabaseDbEnabled()) return Response.json({ success: false, error: "שירות לא זמין" }, { status: 503 });
  const user = await getCurrentUser();
  if (!user) return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const result = await restoreLanding(id, user.id, isAdmin(user));
  if (!result.ok) return Response.json({ success: false, error: result.error }, { status: result.status });
  return Response.json({ success: true, restored: result.restored });
}
