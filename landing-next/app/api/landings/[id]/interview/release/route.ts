import { userCanManageLanding } from "@/lib/auth/admin";
import { releaseSlot } from "@/lib/landings/interview-slots";
import { getCurrentUser } from "@/lib/supabase/ssr";
import { getSupabaseAdmin, isSupabaseDbEnabled } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** The guide frees a slot (for example the person cancelled), so someone else can take it. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isSupabaseDbEnabled()) return Response.json({ success: false, error: "שירות לא זמין" }, { status: 503 });
  const user = await getCurrentUser();
  if (!user) return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  const admin = getSupabaseAdmin();
  const { data: landing } = await admin.from("landings").select("owner_id").eq("id", id).maybeSingle();
  if (!landing || !(await userCanManageLanding(user, id, landing.owner_id))) {
    return Response.json({ success: false, error: "Forbidden" }, { status: 403 });
  }
  const body = (await req.json().catch(() => ({}))) as { slotId?: unknown };
  if (typeof body.slotId !== "string") return Response.json({ success: false, error: "Missing slotId" }, { status: 400 });
  const { data: slot } = await admin.from("interview_slots").select("id").eq("id", body.slotId).eq("landing_id", id).maybeSingle();
  if (!slot) return Response.json({ success: false, error: "Not found" }, { status: 404 });
  await releaseSlot(body.slotId);
  return Response.json({ success: true });
}
