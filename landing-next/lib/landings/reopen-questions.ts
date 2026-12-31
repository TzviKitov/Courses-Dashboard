import { getSupabaseAdmin } from "@/lib/supabase/server";

/**
 * "Open again" keeps the guides' own questions: the interview ones and those for completion
 * and follow-up that everyone gets. Answers and questions about one person stay behind.
 * Best effort: the new activity exists already.
 */
export async function copyQuestions(fromId: string, toId: string): Promise<void> {
  const admin = getSupabaseAdmin();
  const { data: interview } = await admin.from("interview_settings").select("questions").eq("landing_id", fromId).maybeSingle();
  if (interview) await admin.from("interview_settings").upsert({ landing_id: toId, questions: interview.questions }, { onConflict: "landing_id" });
  const { data: own } = await admin
    .from("followup_questions")
    .select("id, stage, label, type, options")
    .eq("landing_id", fromId)
    .is("registration_id", null)
    .is("removed_at", null)
    .order("created_at", { ascending: true });
  if (own?.length) {
    await admin.from("followup_questions").insert(own.map((q) => ({ ...q, landing_id: toId, registration_id: null, removed_at: null })));
  }
}
