/**
 * Acceptance, completion and follow-up: the fields, their allowed values, what counts as
 * filled, and the order of the overview. No server imports, so the browser uses it too.
 */
import type { CustomQuestion } from "@/lib/landings/custom-questions";
import { PROGRAM_AREA_OPTIONS } from "@/types/course";

export const STAGES = ["accept", "finish", "follow"] as const;
export type Stage = (typeof STAGES)[number];
export const STAGE_LABEL: Record<Stage, string> = { accept: "קבלה", finish: "סיום", follow: "השמה / מעקב" };

/** Stages the guides can add their own questions to. */
export const QUESTION_STAGES = ["finish", "follow"] as const;
export type QuestionStage = (typeof QUESTION_STAGES)[number];
export interface StageQuestion extends CustomQuestion {
  stage: QuestionStage;
  /** Set for a question about one person only. */
  only: string | null;
}
/** Several choices are stored one per line. */
export const answerText = (value: string) => value.split("\n").filter(Boolean).join(", ");
export const questionsFor = (questions: StageQuestion[], stage: string, registrationId: string) =>
  questions.filter((q) => q.stage === stage && (q.only === null || q.only === registrationId));

export const OUTCOMES = ["עובד/ת", "לומד/ת", "שירות", "מענה המשך", "לא יודעים", "אחר"];

export interface Participant {
  id: string;
  full_name: string;
  phone?: string | null;
  acceptance_status?: "accepted" | "rejected" | null;
  completion_status?: "completed" | "dropped" | null;
  followup_outcomes?: string[] | null;
  placement_status?: boolean | null;
  placement_where?: string | null;
  form1_notes?: string | null;
  form2_notes?: string | null;
  followup_updated_at?: string | null;
  updatedBy?: string | null;
  /** question id → answer */
  answers?: Record<string, string>;
}

export interface Supplier {
  name: string;
  what: string;
  contact: string;
  opinion: string;
  /** The guide's rating, 1 to 5. */
  rating?: number;
}

export interface ActivityFollowup {
  professionalism_rating: number | null;
  audience_fit_rating: number | null;
  form2_notes: string | null;
  suppliers: Supplier[];
}

export const PARTICIPANT_FIELDS = ["acceptance_status", "form1_notes", "completion_status", "form2_notes", "followup_outcomes", "placement_where"] as const;
export const ACTIVITY_FIELDS = ["professionalism_rating", "audience_fit_rating", "form2_notes", "suppliers"] as const;
export type ParticipantField = (typeof PARTICIPANT_FIELDS)[number];
export type ActivityField = (typeof ACTIVITY_FIELDS)[number];
export const MAX_TEXT = 2000;
export const MAX_SUPPLIERS = 20;

const text = (v: unknown, max = MAX_TEXT): string | null => (typeof v === "string" && v.trim() ? v.slice(0, max) : null);

export function cleanSuppliers(v: unknown): Supplier[] {
  return (Array.isArray(v) ? v : [])
    .slice(0, MAX_SUPPLIERS)
    .map((s) => {
      const x = (s ?? {}) as Record<string, unknown>;
      const rating = Number.isInteger(x.rating) && (x.rating as number) >= 1 && (x.rating as number) <= 5 ? (x.rating as number) : undefined;
      return { name: text(x.name, 200) ?? "", what: text(x.what, 500) ?? "", contact: text(x.contact, 300) ?? "", opinion: text(x.opinion) ?? "", ...(rating ? { rating } : {}) };
    })
    .filter((s) => s.name || s.what || s.contact || s.opinion);
}

/** The stored form of a value, so that "empty" always looks the same. */
export function cleanValue(field: ParticipantField | ActivityField, v: unknown): unknown {
  switch (field) {
    case "acceptance_status":
      return v === "accepted" || v === "rejected" ? v : null;
    case "completion_status":
      return v === "completed" || v === "dropped" ? v : null;
    case "followup_outcomes": {
      const chosen = OUTCOMES.filter((o) => Array.isArray(v) && v.includes(o));
      return chosen.length ? chosen : null;
    }
    case "professionalism_rating":
    case "audience_fit_rating":
      return Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 5 ? v : null;
    case "suppliers":
      return cleanSuppliers(v);
    default:
      return text(v);
  }
}

export const sameValue = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Someone who was not accepted has nothing to finish or follow. */
export const inStage = (p: Participant, stage: Stage) => stage === "accept" || p.acceptance_status !== "rejected";

export function isFilled(p: Participant, stage: Stage): boolean {
  if (stage === "accept") return Boolean(p.acceptance_status);
  if (stage === "finish") return Boolean(p.completion_status);
  return Boolean(p.followup_outcomes?.length) || typeof p.placement_status === "boolean";
}

export const missingIn = (people: Participant[], stage: Stage) => people.filter((p) => inStage(p, stage) && !isFilled(p, stage)).length;

export function followText(p: Participant): string {
  if (p.followup_outcomes?.length) return p.followup_outcomes.join(", ");
  if (p.placement_status === true) return p.placement_where || "בהשמה";
  return p.placement_status === false ? "לא בהשמה" : "";
}

/** The order inside one tab: good news first, then still open, then the rest. */
export function stageRank(p: Participant, stage: Stage): 0 | 1 | 2 {
  if (stage === "accept") return p.acceptance_status === "accepted" ? 0 : p.acceptance_status === "rejected" ? 2 : 1;
  if (stage === "finish") return p.completion_status === "completed" ? 0 : p.completion_status === "dropped" ? 2 : 1;
  if (p.followup_outcomes?.some((o) => o !== "לא יודעים") || p.placement_status === true) return 0;
  return !p.followup_outcomes?.length && p.placement_status === false ? 2 : 1;
}

export const stageOrder = <T extends Participant>(people: T[], stage: Stage): T[] => [...people].sort((a, b) => stageRank(a, stage) - stageRank(b, stage));

/** Placed or continuing first, then finished, accepted and only registered; inside each, א-ב. */
export function overviewOrder<T extends Participant>(people: T[]): T[] {
  const rank = (p: Participant) => {
    const placed = p.followup_outcomes?.some((o) => o !== "לא יודעים") || p.placement_status === true;
    if (placed) return 0;
    if (p.completion_status === "completed") return 1;
    if (p.acceptance_status === "accepted") return 2;
    return 3;
  };
  return [...people].sort((a, b) => rank(a) - rank(b) || a.full_name.localeCompare(b.full_name, "he"));
}

export const AREA_KINDS = ["area", "domain", "unit"] as const;
export type AreaKind = (typeof AREA_KINDS)[number];
export const AREA_KIND_LABEL: Record<AreaKind, string> = { area: "אזור", domain: "תחום", unit: "מחלקה" };

/** "מאיפה בקידום" holds areas, domains and departments in one list. */
export function areaKind(option: string): AreaKind {
  return option.startsWith("אזור ") ? "area" : option.startsWith("תחום ") ? "domain" : "unit";
}
export const areasOfKind = (kind: AreaKind) => PROGRAM_AREA_OPTIONS.filter((o) => areaKind(o) === kind);
