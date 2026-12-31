import { cleanQuestions, type CustomQuestion } from "@/lib/landings/custom-questions";
import { NOTES_KEY } from "@/lib/landings/interview-answers";
import { formatSlot } from "@/lib/landings/interview-time";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export interface InterviewExport {
  questions: CustomQuestion[];
  slots: Map<string, { startsAt: string; approved: boolean }>;
  records: Map<string, { unavailable: boolean; note: string; answers: Record<string, string> }>;
}

/**
 * The interview columns of the registrants file: time, where it stands, and (only for who may
 * see them) a column per interview question and the guide's notes. Empty when the activity has
 * no interviews, so other activities' files do not change.
 */
export function interviewColumns(data: InterviewExport, withAnswers: boolean): { header: string[]; row: (registrationId: string) => string[] } {
  if (data.slots.size === 0 && data.records.size === 0) return { header: [], row: () => [] };
  const header = [
    "מועד ראיון",
    "מצב הראיון",
    "הערת זמינות",
    ...(withAnswers ? [...data.questions.map((q) => `ראיון: ${q.label}`), "הערות מהראיון"] : []),
  ];
  return {
    header,
    row: (id) => {
      const slot = data.slots.get(id);
      const record = data.records.get(id);
      return [
        slot ? formatSlot(slot.startsAt) : "",
        slot ? (slot.approved ? "אושר" : "ממתין לאישור") : record?.unavailable ? "אף מועד לא מתאים" : "לא נבחר מועד",
        record?.note ?? "",
        ...(withAnswers ? [...data.questions.map((q) => record?.answers[q.id] ?? ""), record?.answers[NOTES_KEY] ?? ""] : []),
      ];
    },
  };
}

/** Tables that are not there yet just give empty maps. */
export async function loadInterviewExport(landingId: string): Promise<InterviewExport> {
  const admin = getSupabaseAdmin();
  const [slots, records, settings] = await Promise.all([
    admin.from("interview_slots").select("*").eq("landing_id", landingId).limit(1000),
    admin.from("interview_records").select("registration_id, unavailable, unavailable_note, answers").eq("landing_id", landingId),
    admin.from("interview_settings").select("questions").eq("landing_id", landingId).maybeSingle(),
  ]);
  return {
    questions: cleanQuestions(settings.data?.questions),
    slots: new Map(
      (slots.data ?? [])
        .filter((s) => s.registration_id)
        .map((s) => [s.registration_id as string, { startsAt: s.starts_at as string, approved: Boolean(s.approved_at) }])
    ),
    records: new Map(
      (records.data ?? []).map((r) => [
        r.registration_id as string,
        { unavailable: r.unavailable === true, note: (r.unavailable_note as string | null) ?? "", answers: (r.answers ?? {}) as Record<string, string> },
      ])
    ),
  };
}
