import { computeFollowupDueDates, isFormWindowOpen } from "@/lib/followups/dates";
import { STAGES, missingIn, type Participant, type Stage } from "@/lib/followups/model";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export interface Missing {
  stage: Stage;
  count: number;
}

/** Stages whose time has come and that still miss information, for one activity. */
export function dueMissing(startDate: string | null, endDate: string | null, people: Participant[], now = new Date(), courseType?: string | null): Missing[] {
  const dues = computeFollowupDueDates(startDate, endDate, courseType);
  const due: Record<Stage, Date | null> = { accept: dues.form1, finish: dues.form2, follow: dues.form3 };
  return STAGES.filter((s) => isFormWindowOpen(due[s], now))
    .map((stage) => ({ stage, count: missingIn(people, stage) }))
    .filter((m) => m.count > 0);
}

/** Active registrants of the given activities, page by page (the database returns 1000 at a time). */
export async function participantsByLanding(landingIds: string[]): Promise<Map<string, Participant[]>> {
  const out = new Map<string, Participant[]>();
  const admin = getSupabaseAdmin();
  for (let i = 0; i < landingIds.length; i += 100) {
    const ids = landingIds.slice(i, i + 100);
    for (let from = 0; ; from += 1000) {
      const { data, error } = await admin.from("registrations").select("*").in("landing_id", ids).is("cancelled_at", null).order("created_at").range(from, from + 999);
      if (error) throw new Error(error.message);
      for (const r of (data ?? []) as (Participant & { landing_id: string })[]) {
        out.set(r.landing_id, [...(out.get(r.landing_id) ?? []), r]);
      }
      if ((data?.length ?? 0) < 1000) break;
    }
  }
  return out;
}
