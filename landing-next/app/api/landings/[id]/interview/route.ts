import { cleanInterviewConfig, syncSlots, type InterviewConfig } from "@/lib/landings/interview-slots";
import { learnerHistory, registrationDetails, type PersonRow } from "@/lib/landings/interview-person";
import { authorizeInterviews } from "@/lib/landings/interview-auth";
import { cleanQuestions } from "@/lib/landings/custom-questions";

export const dynamic = "force-dynamic";

/** The guide's view: days and hours, every slot, every registrant and where they stand. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await authorizeInterviews(id);
  if ("error" in auth) return auth.error;
  const { admin, landing, user, canSeeAnswers } = auth;
  const form = (landing.form ?? {}) as { requiresInterview?: boolean; interview?: unknown };
  const [slotsRes, regsRes, recordsRes, settingsRes] = await Promise.all([
    admin.from("interview_slots").select("*").eq("landing_id", id).order("starts_at", { ascending: true }).limit(500),
    admin.from("registrations").select("id, full_name, phone, email, cancelled_at, created_at, user_id, notes, birth_year, referral, acceptance_status").eq("landing_id", id).order("created_at", { ascending: false }).limit(1000),
    admin.from("interview_records").select("registration_id, unavailable, unavailable_note, answers").eq("landing_id", id),
    admin.from("interview_settings").select("questions").eq("landing_id", id).maybeSingle(),
  ]);
  const errors = [slotsRes.error, regsRes.error, recordsRes.error, settingsRes.error].filter(Boolean);
  const unexpected = errors.find((e) => !/does not exist|schema cache|42P01|42703/i.test(e!.message));
  if (unexpected) return Response.json({ success: false, error: unexpected.message }, { status: 500 });

  const records = new Map((recordsRes.data ?? []).map((r) => [r.registration_id as string, r]));
  const slots = slotsRes.data ?? [];
  const slotOf = new Map(slots.filter((s) => s.registration_id).map((s) => [s.registration_id as string, s.id as string]));
  const active = (regsRes.data ?? []).filter((r) => !r.cancelled_at) as (PersonRow & { email: string | null })[];
  const history = canSeeAnswers ? await learnerHistory(user, id, active) : new Map<string, string[]>();
  const people = active
    .map((r) => {
      const record = records.get(r.id as string);
      return {
        id: r.id,
        name: r.full_name,
        phone: r.phone,
        email: r.email,
        slotId: slotOf.get(r.id as string) ?? null,
        unavailable: record?.unavailable === true,
        unavailableNote: (record?.unavailable_note as string | null) ?? null,
        registration: canSeeAnswers ? registrationDetails(landing.form, r) : [],
        history: history.get(r.id) ?? [],
        acceptance: (r as { acceptance_status?: string | null }).acceptance_status ?? null,
        answers: canSeeAnswers ? ((record?.answers as Record<string, string> | undefined) ?? {}) : {},
      };
    });

  return Response.json(
    {
      success: true,
      enabled: form.requiresInterview === true,
      config: cleanInterviewConfig(form.interview),
      tableReady: errors.length === 0,
      canSeeAnswers,
      questions: cleanQuestions(settingsRes.data?.questions),
      people,
      slots: slots.map((s) => ({
        id: s.id,
        startsAt: s.starts_at,
        endsAt: s.ends_at,
        booked: Boolean(s.booked_by),
        registrationId: s.registration_id,
        approved: Boolean(s.approved_at),
      })),
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

/** Save the days/hours (and optionally the on/off switch) and rebuild the free slots. */
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await authorizeInterviews(id);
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
