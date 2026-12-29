/**
 * Extra registration questions a guide adds to a landing page: free text, one choice, or
 * several choices, each required or optional. The questions live in the landing's `form`
 * JSON. The answers are saved next to the registration as readable text (see answersToText),
 * so they show in the registrants list and the CSV with no database change.
 */

export type QuestionType = "text" | "single" | "multi";

export interface CustomQuestion {
  id: string;
  label: string;
  type: QuestionType;
  /** Choices, for "single" and "multi". */
  options: string[];
  required: boolean;
}

export const MAX_QUESTIONS = 10;
export const MAX_OPTIONS = 12;
export const MAX_LABEL = 120;
export const MAX_OPTION = 80;
export const MAX_TEXT_ANSWER = 500;

export const QUESTION_TYPE_LABEL: Record<QuestionType, string> = {
  text: "טקסט חופשי",
  single: "בחירה אחת",
  multi: "בחירה מרובה",
};

const TYPES = new Set<QuestionType>(["text", "single", "multi"]);

function str(v: unknown, max: number): string {
  return typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

/** Clean what the browser sent as a question list; drops anything that is not a usable question. */
export function cleanQuestions(raw: unknown): CustomQuestion[] {
  if (!Array.isArray(raw)) return [];
  const out: CustomQuestion[] = [];
  const ids = new Set<string>();
  for (const item of raw) {
    if (out.length >= MAX_QUESTIONS) break;
    const r = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
    const label = str(r.label, MAX_LABEL);
    const type = TYPES.has(r.type as QuestionType) ? (r.type as QuestionType) : null;
    if (!label || !type) continue;
    let options: string[] = [];
    if (type !== "text") {
      const seen = new Set<string>();
      for (const o of Array.isArray(r.options) ? r.options : []) {
        const v = str(o, MAX_OPTION);
        if (v && !seen.has(v) && options.length < MAX_OPTIONS) {
          seen.add(v);
          options.push(v);
        }
      }
      if (options.length < 2) continue; // a choice needs at least two choices
    } else {
      options = [];
    }
    let id = typeof r.id === "string" && /^[a-z0-9_-]{1,24}$/i.test(r.id) ? r.id : `q${out.length + 1}`;
    while (ids.has(id)) id = `${id}x`;
    ids.add(id);
    out.push({ id, label, type, options, required: r.required === true });
  }
  return out;
}

/**
 * cleanQuestions drops a question it cannot use. Say so before saving, instead of losing it
 * silently. Returns a message for the guide, or null when nothing would be lost.
 */
export function unusableQuestionMessage(raw: unknown): string | null {
  if (!Array.isArray(raw)) return null;
  const labels = new Set<string>();
  for (const [i, item] of raw.entries()) {
    const r = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
    const label = str(r.label, MAX_LABEL);
    const options = new Set(
      (Array.isArray(r.options) ? r.options : []).map((o) => str(o, MAX_OPTION)).filter(Boolean)
    );
    if (!label) return `בשאלה מספר ${i + 1} חסר הנוסח של השאלה. כתבו אותו או מחקו את השאלה.`;
    // each question is its own column in the registrants list, so two cannot share a name
    if (labels.has(label)) return `השאלה "${label}" מופיעה פעמיים. שנו את הנוסח של אחת מהן או מחקו אותה.`;
    labels.add(label);
    if ((r.type === "single" || r.type === "multi") && options.size < 2) {
      return `בשאלה "${label}" צריך לפחות שתי תשובות שונות לבחירה. הוסיפו תשובה או מחקו את השאלה.`;
    }
  }
  return null;
}

export type Answers = Record<string, string | string[]>;

export type AnswersResult = { ok: true; answers: Answers } | { ok: false; error: string };

/** Check the answers against the landing's questions; unknown ids are dropped. */
export function validateAnswers(questions: CustomQuestion[], raw: unknown): AnswersResult {
  const input = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const answers: Answers = {};
  for (const q of questions) {
    const v = input[q.id];
    if (q.type === "text") {
      const text = typeof v === "string" ? v.trim().slice(0, MAX_TEXT_ANSWER) : "";
      if (!text) {
        if (q.required) return { ok: false, error: `חסרה תשובה: ${q.label}` };
        continue;
      }
      answers[q.id] = text;
    } else if (q.type === "single") {
      const choice = typeof v === "string" ? v : "";
      if (!choice) {
        if (q.required) return { ok: false, error: `חסרה תשובה: ${q.label}` };
        continue;
      }
      if (!q.options.includes(choice)) return { ok: false, error: `תשובה לא תקינה: ${q.label}` };
      answers[q.id] = choice;
    } else {
      const list = Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
      const chosen = q.options.filter((o) => list.includes(o));
      if (list.length > 0 && chosen.length !== new Set(list).size) {
        return { ok: false, error: `תשובה לא תקינה: ${q.label}` };
      }
      if (chosen.length === 0) {
        if (q.required) return { ok: false, error: `חסרה תשובה: ${q.label}` };
        continue;
      }
      answers[q.id] = chosen;
    }
  }
  return { ok: true, answers };
}

/** Readable lines, one per answered question, for the registrants list and the CSV. */
export function answersToText(questions: CustomQuestion[], answers: Answers): string {
  return questions
    .filter((q) => answers[q.id] !== undefined)
    .map((q) => {
      const a = answers[q.id];
      // one line per answer, so splitAnswers can put each one back in its own column
      return `${q.label}: ${(Array.isArray(a) ? a.join(", ") : a).replace(/\s*[\r\n]+\s*/g, " ")}`;
    })
    .join("\n");
}

/** What goes into the registration "notes" column: the registrant's own note, then the answers. */
export function composeNotes(note: string | null | undefined, answersText: string): string | null {
  const own = (note ?? "").trim();
  if (!answersText) return own || null;
  return own ? `${own}\n---\n${answersText}` : answersText;
}

/**
 * The reverse of answersToText: one value per current question, and whatever else the notes
 * hold (a registrant's own note, the interview time, answers to questions since removed).
 */
export function splitAnswers(
  questions: CustomQuestion[],
  notes: string | null | undefined
): { byId: Record<string, string>; rest: string } {
  const byId: Record<string, string> = {};
  const rest: string[] = [];
  // longest first, so "שם: בית" is not mistaken for a question called "שם"
  const sorted = [...questions].sort((a, b) => b.label.length - a.label.length);
  for (const line of (notes ?? "").split(/\r?\n/)) {
    const q = sorted.find((x) => byId[x.id] === undefined && line.startsWith(`${x.label}: `));
    if (q) byId[q.id] = line.slice(q.label.length + 2).trim();
    else if (line.trim() && line.trim() !== "---") rest.push(line.trim());
  }
  return { byId, rest: rest.join("\n") };
}
