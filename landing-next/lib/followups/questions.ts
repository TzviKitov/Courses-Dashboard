/** The guides' own questions for completion and follow-up (server side). */
import { STAGE_LABEL, answerText, type StageQuestion } from "@/lib/followups/model";
import { getSupabaseAdmin } from "@/lib/supabase/server";

type Row = { id: string; stage: StageQuestion["stage"]; registration_id: string | null; label: string; type: StageQuestion["type"]; options: unknown; removed_at: string | null };

export async function loadStageQuestions(landingId: string): Promise<{ questions: StageQuestion[]; error: boolean }> {
  const { data, error } = await getSupabaseAdmin()
    .from("followup_questions")
    .select("id, stage, registration_id, label, type, options, removed_at")
    .eq("landing_id", landingId)
    .is("removed_at", null)
    .order("created_at", { ascending: true });
  return {
    error: Boolean(error),
    questions: ((data ?? []) as Row[]).map((q) => ({
      id: q.id,
      stage: q.stage,
      only: q.registration_id ?? null,
      label: q.label,
      type: q.type,
      options: Array.isArray(q.options) ? (q.options as string[]) : [],
      required: false,
    })),
  };
}

/** registration id → question id → answer, page by page (the database returns 1000 at a time). */
export async function loadStageAnswers(landingId: string): Promise<Map<string, Record<string, string>>> {
  const out = new Map<string, Record<string, string>>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await getSupabaseAdmin()
      .from("followup_answers")
      .select("registration_id, question_id, value")
      .eq("landing_id", landingId)
      .order("registration_id")
      .range(from, from + 999);
    if (error) break; // before the database update there are no answers yet
    for (const r of (data ?? []) as { registration_id: string; question_id: string; value: string }[]) {
      out.set(r.registration_id, { ...out.get(r.registration_id), [r.question_id]: r.value });
    }
    if ((data?.length ?? 0) < 1000) break;
  }
  return out;
}

/**
 * Spreadsheet columns for the guides' own questions: one per question everyone gets, and one
 * for questions asked about a single person. Answers are about people, so they are
 * included for whoever may see interview answers (the activity's guides).
 */
export async function ownQuestionColumns(landingId: string, allowed: boolean) {
  const empty = { header: [] as string[], row: () => [] as string[] };
  if (!allowed) return empty;
  const { questions } = await loadStageQuestions(landingId);
  if (questions.length === 0) return empty;
  const answers = await loadStageAnswers(landingId);
  const shared = questions.filter((q) => q.only === null);
  const personal = questions.filter((q) => q.only !== null);
  return {
    header: [...shared.map((q) => `${STAGE_LABEL[q.stage]}: ${q.label}`), ...(personal.length ? ["שאלות אישיות"] : [])],
    row: (registrationId: string) => {
      const mine = answers.get(registrationId) ?? {};
      return [
        ...shared.map((q) => answerText(mine[q.id] ?? "")),
        ...(personal.length
          ? [personal.filter((q) => q.only === registrationId).map((q) => `${q.label}: ${answerText(mine[q.id] ?? "")}`).join(" | ")]
          : []),
      ];
    },
  };
}
