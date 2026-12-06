import { listPublicSlots } from "@/lib/landings/interview-slots";
import { isSupabaseDbEnabled } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** Public: the open interview slots of an activity and which are still free. No names. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isSupabaseDbEnabled()) return Response.json({ success: true, slots: [] });
  try {
    const slots = await listPublicSlots(id);
    return Response.json({ success: true, slots }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("interview slots list failed:", error);
    return Response.json({ success: false, error: "לא ניתן לטעון את מועדי הראיון" }, { status: 500 });
  }
}
