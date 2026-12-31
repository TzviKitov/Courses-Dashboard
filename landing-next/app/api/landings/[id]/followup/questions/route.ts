import { randomUUID } from "node:crypto";
import { requireLandingAccess } from "@/lib/followups/access";
import { QUESTION_STAGES, type QuestionStage } from "@/lib/followups/model";
import { loadStageQuestions } from "@/lib/followups/questions";
import { MAX_QUESTIONS, cleanQuestions, unusableQuestionMessage } from "@/lib/landings/custom-questions";
import { getSupabaseAdmin, isSupabaseDbEnabled } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/supabase/ssr";

export const dynamic = "force-dynamic";

const bad = (error: string, status = 400) => Response.json({ success: false, error }, { status });
const NOT_READY = "השאלות עוד לא הופעלו בבסיס הנתונים. פנו למנהל המערכת.";

async function authorize(id: string) {
  if (!isSupabaseDbEnabled()) return { error: bad("DB disabled", 503) } as const;
  const user = await getCurrentUser();
  if (!user) return { error: bad("צריך להתחבר", 401) } as const;
  const access = await requireLandingAccess(user, id);
  if ("error" in access) return { error: access.error } as const;
  return { user } as const;
}

/** Add one question, from a participant card: for everyone, or for that person only. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await authorize(id);
  if ("error" in auth) return auth.error;
  const body = (await req.json().catch(() => ({}))) as { stage?: string; question?: unknown; registrationId?: unknown };
  if (!QUESTION_STAGES.includes(body.stage as QuestionStage)) return bad("Unknown stage");
  const problem = unusableQuestionMessage([body.question]);
  if (problem) return bad(problem.replace("מספר 1 ", ""));
  const [question] = cleanQuestions([body.question]);
  if (!question) return bad("כתבו את השאלה");
  const only = typeof body.registrationId === "string" ? body.registrationId : null;
  const admin = getSupabaseAdmin();
  if (only) {
    const { data } = await admin.from("registrations").select("id").eq("id", only).eq("landing_id", id).maybeSingle();
    if (!data) return bad("ההרשמה לא נמצאה", 404);
  }
  const { questions, error } = await loadStageQuestions(id);
  if (error) return bad(NOT_READY, 500);
  const same = questions.filter((q) => q.stage === body.stage && (q.only === null || q.only === only));
  if (same.some((q) => q.label === question.label)) return bad("השאלה הזאת כבר קיימת");
  if (same.filter((q) => q.only === only).length >= MAX_QUESTIONS) return bad(`אפשר עד ${MAX_QUESTIONS} שאלות`);
  const { error: failed } = await admin.from("followup_questions").insert({
    landing_id: id,
    id: `q${randomUUID().replace(/-/g, "").slice(0, 20)}`,
    stage: body.stage,
    registration_id: only,
    label: question.label,
    type: question.type,
    options: question.options,
    removed_at: null,
    created_by: auth.user.id,
  });
  if (failed) return bad(NOT_READY, 500);
  return Response.json({ success: true });
}

/**
 * The edit page saves the questions everyone gets for one stage. `known` is what that page
 * loaded: only those can be removed, so a question a colleague added meanwhile stays.
 */
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await authorize(id);
  if ("error" in auth) return auth.error;
  const body = (await req.json().catch(() => ({}))) as { stage?: string; questions?: unknown; known?: unknown };
  if (!QUESTION_STAGES.includes(body.stage as QuestionStage)) return bad("Unknown stage");
  const problem = unusableQuestionMessage(body.questions);
  if (problem) return bad(problem);
  const questions = cleanQuestions(body.questions);
  const admin = getSupabaseAdmin();
  const kept = new Set(questions.map((q) => q.id));
  const removed = (Array.isArray(body.known) ? body.known : []).filter((x): x is string => typeof x === "string" && !kept.has(x));
  const results = await Promise.all([
    ...questions.map((q) =>
      admin.from("followup_questions").upsert(
        { landing_id: id, id: q.id, stage: body.stage, registration_id: null, label: q.label, type: q.type, options: q.options, removed_at: null },
        { onConflict: "landing_id,id" }
      )
    ),
    ...removed.map((q) => admin.from("followup_questions").update({ removed_at: new Date().toISOString() }).eq("landing_id", id).eq("id", q)),
  ]);
  if (results.some((r) => r.error)) return bad(NOT_READY, 500);
  return Response.json({ success: true });
}

/** Remove a question. The answers written stay in the database; they are just not shown. */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await authorize(id);
  if ("error" in auth) return auth.error;
  const questionId = new URL(req.url).searchParams.get("questionId") ?? "";
  const { error } = await getSupabaseAdmin().from("followup_questions").update({ removed_at: new Date().toISOString() }).eq("landing_id", id).eq("id", questionId);
  if (error) return bad(NOT_READY, 500);
  return Response.json({ success: true });
}
