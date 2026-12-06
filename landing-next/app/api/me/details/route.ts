import { cleanMyDetails, getMyDetails, saveMyDetails } from "@/lib/auth/my-details";
import { getCurrentUser } from "@/lib/supabase/ssr";
import { isSupabaseDbEnabled } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** The signed-in guide's saved personal details (name, phone, job title, contact email). */
export async function GET() {
  if (!isSupabaseDbEnabled()) return Response.json({ success: true, details: null });
  const user = await getCurrentUser();
  if (!user) return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  return Response.json({ success: true, details: await getMyDetails(user) }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function PUT(req: Request) {
  if (!isSupabaseDbEnabled()) return Response.json({ success: false, error: "שירות לא זמין" }, { status: 503 });
  const user = await getCurrentUser();
  if (!user) return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return Response.json({ success: false, error: "Invalid JSON" }, { status: 400 });
  }
  const details = cleanMyDetails(body);
  await saveMyDetails(user, details);
  return Response.json({ success: true, details });
}
