import { getProfile } from "@/lib/auth/profiles";
import { cleanSuppliers, type ActivityFollowup, type Participant, type StageQuestion } from "@/lib/followups/model";
import { loadStageAnswers, loadStageQuestions } from "@/lib/followups/questions";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import type { User } from "@supabase/supabase-js";

export interface FollowupState {
  people: Participant[];
  activity: ActivityFollowup;
  questions: StageQuestion[];
  /** Others who have this activity open right now, and on whom. */
  present: { name: string; target: string }[];
  /** False until schema-followup-v2.sql has been run. */
  ready: boolean;
}

export async function displayName(user: User): Promise<string> {
  return (await getProfile(user.id))?.display_name || user.email?.split("@")[0] || "מדריך/ה";
}

/**
 * Everything the acceptance / completion / follow-up screen shows. The notes written here are
 * the form's own fields: whoever manages the activity reads and writes them, as in the old
 * forms. The guide's private registration notes stay behind their own permission.
 */
export async function loadFollowup(user: User, landingId: string): Promise<FollowupState> {
  const admin = getSupabaseAdmin();
  const [regs, followup, presence, asked, answers] = await Promise.all([
    admin.from("registrations").select("*").eq("landing_id", landingId).is("cancelled_at", null).order("created_at", { ascending: true }).limit(1000),
    admin.from("landing_followups").select("*").eq("landing_id", landingId).maybeSingle(),
    admin.from("followup_presence").select("user_id, name, target, seen_at").eq("landing_id", landingId),
    loadStageQuestions(landingId),
    loadStageAnswers(landingId),
  ]);
  if (regs.error) throw new Error(regs.error.message);
  const rows = (regs.data ?? []) as (Record<string, unknown> & Participant & { followup_updated_by?: string | null })[];

  const editors = [...new Set(rows.map((r) => r.followup_updated_by).filter(Boolean))] as string[];
  const { data: profiles } = editors.length ? await admin.from("profiles").select("id, display_name").in("id", editors) : { data: [] };
  const names = new Map((profiles ?? []).map((p) => [p.id as string, (p.display_name as string | null) ?? ""]));

  const since = Date.now() - 15_000;
  return {
    ready: !presence.error && !asked.error,
    questions: asked.questions,
    present: (presence.data ?? [])
      .filter((p) => p.user_id !== user.id && Date.parse(p.seen_at as string) > since)
      .map((p) => ({ name: p.name as string, target: p.target as string })),
    people: rows.map((r) => ({
      id: r.id,
      full_name: r.full_name,
      answers: answers.get(r.id) ?? {},
      phone: r.phone,
      acceptance_status: r.acceptance_status ?? null,
      completion_status: r.completion_status ?? null,
      followup_outcomes: r.followup_outcomes ?? null,
      placement_status: r.placement_status ?? null,
      placement_where: r.placement_where ?? null,
      form1_notes: r.form1_notes ?? null,
      form2_notes: r.form2_notes ?? null,
      followup_updated_at: r.followup_updated_at ?? null,
      updatedBy: r.followup_updated_by ? (names.get(r.followup_updated_by) ?? null) : null,
    })),
    activity: {
      professionalism_rating: (followup.data?.professionalism_rating as number | null) ?? null,
      audience_fit_rating: (followup.data?.audience_fit_rating as number | null) ?? null,
      form2_notes: (followup.data?.form2_notes as string | null) ?? null,
      suppliers: cleanSuppliers(followup.data?.suppliers),
    },
  };
}
