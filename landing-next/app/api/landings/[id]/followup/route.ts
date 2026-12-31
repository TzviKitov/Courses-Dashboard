import { requireLandingAccess } from "@/lib/followups/access";
import {
  ACTIVITY_FIELDS,
  MAX_TEXT,
  PARTICIPANT_FIELDS,
  cleanValue,
  sameValue,
  type ActivityField,
  type ParticipantField,
} from "@/lib/followups/model";
import { loadStageQuestions } from "@/lib/followups/questions";
import { displayName, loadFollowup } from "@/lib/followups/store";
import { getSupabaseAdmin, isSupabaseDbEnabled } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/supabase/ssr";

export const dynamic = "force-dynamic";

const bad = (error: string, status = 400) => Response.json({ success: false, error }, { status });
const noStore = { headers: { "Cache-Control": "private, no-store" } };

async function authorize(id: string) {
  if (!isSupabaseDbEnabled()) return { error: bad("DB disabled", 503) } as const;
  const user = await getCurrentUser();
  if (!user) return { error: bad("צריך להתחבר", 401) } as const;
  const access = await requireLandingAccess(user, id);
  if ("error" in access) return { error: access.error } as const;
  return { user, landing: access.landing } as const;
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await authorize(id);
  if ("error" in auth) return auth.error;
  return Response.json({ success: true, ...(await loadFollowup(auth.user, id)) }, noStore);
}

/** "I am here, on this person": remembered for a few seconds, answered with the fresh state. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await authorize(id);
  if ("error" in auth) return auth.error;
  const body = (await req.json().catch(() => ({}))) as { target?: unknown };
  await getSupabaseAdmin()
    .from("followup_presence")
    .upsert(
      { landing_id: id, user_id: auth.user.id, name: await displayName(auth.user), target: typeof body.target === "string" ? body.target.slice(0, 60) : "", seen_at: new Date().toISOString() },
      { onConflict: "landing_id,user_id" }
    );
  return Response.json({ success: true, ...(await loadFollowup(auth.user, id)) }, noStore);
}

/**
 * Save one field of one person (or of the activity). `base` is what the writer saw before
 * changing it: when someone else changed it meanwhile nothing is written and their value is
 * returned, so two guides never silently overwrite each other.
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await authorize(id);
  if ("error" in auth) return auth.error;
  const body = (await req.json().catch(() => ({}))) as { target?: string; field?: string; value?: unknown; base?: unknown; force?: boolean };
  if (body.field?.startsWith("answer:")) return saveAnswer(auth.user.id, id, body);
  const activity = body.target === "activity";
  const allowed: readonly string[] = activity ? ACTIVITY_FIELDS : PARTICIPANT_FIELDS;
  if (!body.target || !body.field || !allowed.includes(body.field)) return bad("Unknown field");
  const field = body.field as ParticipantField | ActivityField;
  const value = cleanValue(field, body.value);
  const admin = getSupabaseAdmin();
  const now = new Date().toISOString();

  const current = activity
    ? await admin.from("landing_followups").select("*").eq("landing_id", id).maybeSingle()
    : await admin.from("registrations").select("*").eq("id", body.target).eq("landing_id", id).is("cancelled_at", null).maybeSingle();
  if (current.error) return bad(current.error.message, 500);
  if (!activity && !current.data) return bad("ההרשמה לא נמצאה או בוטלה", 404);
  const stored = cleanValue(field, (current.data as Record<string, unknown> | null)?.[field]);
  if (!body.force && !sameValue(stored, cleanValue(field, body.base)) && !sameValue(stored, value)) {
    return Response.json({ success: false, conflict: true, current: stored }, { status: 409 });
  }

  // the older "submitted" columns still feed the insights page
  const stamp =
    field === "acceptance_status" || field === "form1_notes"
      ? { form1_submitted_at: now }
      : field === "followup_outcomes" || field === "placement_where"
        ? { form3_submitted_at: now }
        : { form2_submitted_at: now };

  const { error } = activity
    ? await admin.from("landing_followups").upsert({ landing_id: id, [field]: value, form2_submitted_at: now }, { onConflict: "landing_id" })
    : await admin
        .from("registrations")
        .update({
          [field]: value,
          ...stamp,
          ...(field === "followup_outcomes"
            ? { placement_status: value ? (value as string[]).some((o) => o !== "לא יודעים" && o !== "אחר") : null }
            : {}),
          followup_updated_by: auth.user.id,
          followup_updated_at: now,
        })
        .eq("id", body.target)
        .eq("landing_id", id);
  if (error) {
    const missing = /column|does not exist|schema cache/i.test(error.message);
    return bad(missing ? "המעקב עוד לא הופעל בבסיס הנתונים. פנו למנהל המערכת." : error.message, 500);
  }
  return Response.json({ success: true, value });
}

/** One answer to one of the guides' own questions, with the same "do not overwrite" rule. */
async function saveAnswer(userId: string, landingId: string, body: { target?: string; field?: string; value?: unknown; base?: unknown; force?: boolean }) {
  const questionId = (body.field ?? "").slice("answer:".length);
  const registrationId = body.target ?? "";
  const admin = getSupabaseAdmin();
  const [{ questions, error }, { data: reg }] = await Promise.all([
    loadStageQuestions(landingId),
    admin.from("registrations").select("id").eq("id", registrationId).eq("landing_id", landingId).is("cancelled_at", null).maybeSingle(),
  ]);
  if (error) return bad("השאלות עוד לא הופעלו בבסיס הנתונים. פנו למנהל המערכת.", 500);
  if (!reg) return bad("ההרשמה לא נמצאה או בוטלה", 404);
  const question = questions.find((q) => q.id === questionId && (q.only === null || q.only === registrationId));
  if (!question) return bad("השאלה הוסרה", 404);

  const clean = (v: unknown) => {
    const text = typeof v === "string" ? v : "";
    if (question.type === "text") return text.trim() ? text.slice(0, MAX_TEXT) : "";
    const chosen = question.options.filter((o) => text.split("\n").includes(o));
    return (question.type === "single" ? chosen.slice(0, 1) : chosen).join("\n");
  };
  const value = clean(body.value);
  const { data: current, error: readError } = await admin.from("followup_answers").select("value").eq("registration_id", registrationId).eq("question_id", questionId).maybeSingle();
  if (readError) return bad(readError.message, 500);
  const stored = (current?.value as string | undefined) ?? "";
  if (!body.force && stored !== (typeof body.base === "string" ? body.base : "") && stored !== value) {
    return Response.json({ success: false, conflict: true, current: stored }, { status: 409 });
  }
  const now = new Date().toISOString();
  const { error: failed } = await admin
    .from("followup_answers")
    .upsert({ registration_id: registrationId, question_id: questionId, landing_id: landingId, value, updated_by: userId, updated_at: now }, { onConflict: "registration_id,question_id" });
  if (failed) return bad(failed.message, 500);
  await admin.from("registrations").update({ followup_updated_by: userId, followup_updated_at: now }).eq("id", registrationId).eq("landing_id", landingId);
  return Response.json({ success: true, value });
}
