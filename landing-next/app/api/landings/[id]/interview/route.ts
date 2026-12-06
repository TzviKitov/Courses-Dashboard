import { userCanManageLanding } from "@/lib/auth/admin";
import { cleanInterviewConfig, syncSlots, type InterviewConfig } from "@/lib/landings/interview-slots";
import { getCurrentUser } from "@/lib/supabase/ssr";
import { getSupabaseAdmin, isSupabaseDbEnabled } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

async function authorize(id: string) {
  if (!isSupabaseDbEnabled()) return { error: Response.json({ success: false, error: "שירות לא זמין" }, { status: 503 }) } as const;
  const user = await getCurrentUser();
  if (!user) return { error: Response.json({ success: false, error: "Unauthorized" }, { status: 401 }) } as const;
  const admin = getSupabaseAdmin();
  const { data: landing } = await admin.from("landings").select("owner_id, form").eq("id", id).maybeSingle();
  if (!landing) return { error: Response.json({ success: false, error: "Not found" }, { status: 404 }) } as const;
  if (!(await userCanManageLanding(user, id, landing.owner_id))) {
    return { error: Response.json({ success: false, error: "Forbidden" }, { status: 403 }) } as const;
  }
  return { admin, landing } as const;
}

/** The guide's view: the saved days/hours, and every slot with who holds it. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await authorize(id);
  if ("error" in auth) return auth.error;
  const form = (auth.landing.form ?? {}) as { requiresInterview?: boolean; interview?: unknown };
  const config = cleanInterviewConfig(form.interview);
  const { data: slots, error } = await auth.admin
    .from("interview_slots")
    .select("id, starts_at, ends_at, booked_by, registration_id")
    .eq("landing_id", id)
    .order("starts_at", { ascending: true })
    .limit(500);
  if (error && !/does not exist|schema cache|42P01/i.test(error.message)) {
    return Response.json({ success: false, error: error.message }, { status: 500 });
  }
  const regIds = (slots ?? []).map((s) => s.registration_id).filter(Boolean) as string[];
  const names = new Map<string, { name: string; phone: string }>();
  if (regIds.length) {
    const { data: regs } = await auth.admin.from("registrations").select("id, full_name, phone").in("id", regIds);
    for (const r of regs ?? []) names.set(r.id as string, { name: r.full_name as string, phone: r.phone as string });
  }
  return Response.json(
    {
      success: true,
      enabled: form.requiresInterview === true,
      config,
      tableReady: !error,
      slots: (slots ?? []).map((s) => ({
        id: s.id,
        startsAt: s.starts_at,
        endsAt: s.ends_at,
        booked: Boolean(s.booked_by),
        who: s.registration_id ? names.get(s.registration_id as string) ?? null : null,
      })),
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

/** Save the days/hours (and optionally the on/off switch) and rebuild the free slots. */
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await authorize(id);
  if ("error" in auth) return auth.error;
  let body: { config?: unknown; enabled?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ success: false, error: "Invalid JSON" }, { status: 400 });
  }
  const config: InterviewConfig = cleanInterviewConfig(body.config);
  const form = { ...((auth.landing.form ?? {}) as Record<string, unknown>), interview: config } as Record<string, unknown>;
  if (typeof body.enabled === "boolean") form.requiresInterview = body.enabled;

  const { error } = await auth.admin.from("landings").update({ form }).eq("id", id);
  if (error) return Response.json({ success: false, error: error.message }, { status: 500 });
  try {
    const counts = await syncSlots(id, config);
    return Response.json({ success: true, config, enabled: form.requiresInterview === true, ...counts });
  } catch (e) {
    const message = e instanceof Error ? e.message : "שגיאה";
    const missing = /does not exist|schema cache|42P01/i.test(message);
    return Response.json(
      { success: false, error: missing ? "יומן הראיונות עוד לא הופעל בבסיס הנתונים" : message },
      { status: 500 }
    );
  }
}
