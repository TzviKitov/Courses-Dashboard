"use client";

import { Switch } from "@/components/ui/Switch";
import {
  MAX_LABEL,
  MAX_OPTIONS,
  MAX_QUESTIONS,
  QUESTION_TYPE_LABEL,
  type CustomQuestion,
  type QuestionType,
} from "@/lib/landings/custom-questions";

const input =
  "w-full h-11 px-3 rounded-lg border border-gray-200 bg-white text-gray-900 text-sm outline-none focus:ring-2 focus:ring-course";

/**
 * Add extra questions to the registration form: free text, one choice or several choices,
 * and whether each one is required. Options are typed one per line.
 */
export function CustomQuestionsEditor({
  value,
  onChange,
}: {
  value: CustomQuestion[];
  onChange: (next: CustomQuestion[]) => void;
}) {
  const update = (index: number, patch: Partial<CustomQuestion>) =>
    onChange(value.map((q, i) => (i === index ? { ...q, ...patch } : q)));

  const move = (index: number, delta: number) => {
    const to = index + delta;
    if (to < 0 || to >= value.length) return;
    const next = [...value];
    [next[index], next[to]] = [next[to], next[index]];
    onChange(next);
  };

  const add = () =>
    onChange([
      ...value,
      { id: `q${Date.now().toString(36)}`, label: "", type: "text", options: [], required: false },
    ]);

  return (
    <div className="space-y-3">
      {value.length === 0 && (
        <p className="text-sm text-gray-500">אין שאלות נוספות. הטופס כולל רק את שדות ההרשמה הרגילים.</p>
      )}

      {value.map((q, i) => (
        <div key={q.id} className="rounded-xl border border-gray-200 bg-white p-3 space-y-3">
          <div className="flex items-start gap-2">
            <input
              className={input}
              value={q.label}
              maxLength={MAX_LABEL}
              placeholder={`שאלה ${i + 1}`}
              aria-label={`נוסח שאלה ${i + 1}`}
              onChange={(e) => update(i, { label: e.target.value })}
            />
            <button
              type="button"
              aria-label={`מחיקת שאלה ${i + 1}`}
              title="מחיקת השאלה"
              onClick={() => onChange(value.filter((_, j) => j !== i))}
              className="h-11 w-11 shrink-0 rounded-lg border border-gray-200 text-gray-500 hover:text-red-600 hover:border-red-200"
            >
              <span className="material-symbols-rounded" aria-hidden style={{ fontSize: 20 }}>close</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              className="h-10 px-3 rounded-lg border border-gray-200 bg-white text-sm"
              value={q.type}
              aria-label={`סוג שאלה ${i + 1}`}
              onChange={(e) => {
                const type = e.target.value as QuestionType;
                update(i, { type, options: type === "text" ? [] : q.options });
              }}
            >
              {(Object.keys(QUESTION_TYPE_LABEL) as QuestionType[]).map((t) => (
                <option key={t} value={t}>
                  {QUESTION_TYPE_LABEL[t]}
                </option>
              ))}
            </select>

            <span className="inline-flex items-center gap-2 text-sm text-gray-700">
              חובה
              <Switch
                label={`שאלה ${i + 1} חובה`}
                checked={q.required}
                onChange={(required) => update(i, { required })}
              />
            </span>

            <span className="ms-auto inline-flex gap-1">
              <button
                type="button"
                aria-label="הזזה למעלה"
                disabled={i === 0}
                onClick={() => move(i, -1)}
                className="h-9 w-9 rounded-lg border border-gray-200 text-gray-600 disabled:opacity-40"
              >
                <span className="material-symbols-rounded" aria-hidden style={{ fontSize: 18 }}>arrow_upward</span>
              </button>
              <button
                type="button"
                aria-label="הזזה למטה"
                disabled={i === value.length - 1}
                onClick={() => move(i, 1)}
                className="h-9 w-9 rounded-lg border border-gray-200 text-gray-600 disabled:opacity-40"
              >
                <span className="material-symbols-rounded" aria-hidden style={{ fontSize: 18 }}>arrow_downward</span>
              </button>
            </span>
          </div>

          {q.type !== "text" && (
            <label className="block">
              <span className="text-xs text-gray-500">
                אפשרויות, כל אחת בשורה נפרדת (לפחות 2, עד {MAX_OPTIONS})
              </span>
              <textarea
                rows={Math.max(3, q.options.length + 1)}
                className="mt-1 w-full p-3 rounded-lg border border-gray-200 bg-white text-sm outline-none focus:ring-2 focus:ring-course"
                defaultValue={q.options.join("\n")}
                onBlur={(e) =>
                  update(i, {
                    options: e.target.value
                      .split("\n")
                      .map((o) => o.trim())
                      .filter(Boolean),
                  })
                }
              />
            </label>
          )}
        </div>
      ))}

      <button
        type="button"
        onClick={add}
        disabled={value.length >= MAX_QUESTIONS}
        className="h-10 px-4 rounded-lg border border-gray-200 bg-white text-sm font-semibold text-gray-900 disabled:opacity-50"
      >
        + הוספת שאלה {value.length >= MAX_QUESTIONS ? `(עד ${MAX_QUESTIONS})` : ""}
      </button>
    </div>
  );
}
