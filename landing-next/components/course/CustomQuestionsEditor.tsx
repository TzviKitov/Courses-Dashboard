"use client";

import { Switch } from "@/components/ui/Switch";
import {
  MAX_LABEL,
  MAX_OPTION,
  MAX_OPTIONS,
  MAX_QUESTIONS,
  QUESTION_TYPE_LABEL,
  type CustomQuestion,
  type QuestionType,
} from "@/lib/landings/custom-questions";

const input =
  "w-full h-11 px-3 rounded-lg border border-gray-200 bg-white text-gray-900 text-sm outline-none focus:ring-2 focus:ring-course";
const smallButton =
  "h-9 min-w-9 px-2 rounded-lg border border-gray-200 bg-white text-sm text-gray-600 disabled:opacity-40";

const newId = () => `q${Date.now().toString(36)}`;

function Icon({ name, size = 18 }: { name: string; size?: number }) {
  return (
    <span className="material-symbols-rounded" aria-hidden style={{ fontSize: size }}>
      {name}
    </span>
  );
}

/** A field every registration form has. */
function FixedField({ label, action }: { label: string; action?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white px-3 py-2.5 flex items-center justify-between gap-3">
      <span className="text-sm font-semibold text-gray-900">{label}</span>
      {action ?? <span className="text-xs text-gray-400">קבוע</span>}
    </div>
  );
}

/**
 * The registration form, edited like a Google Form: the fixed fields, an email field that can
 * be removed, and the guide's own questions (free text, one choice or several choices).
 */
export function CustomQuestionsEditor({
  value,
  onChange,
  hideEmail,
  onHideEmailChange,
  questionsOnly = false,
}: {
  value: CustomQuestion[];
  onChange: (next: CustomQuestion[]) => void;
  hideEmail?: boolean;
  onHideEmailChange?: (next: boolean) => void;
  /** Just the guide's questions: no fixed registration fields and no "required" switch. */
  questionsOnly?: boolean;
}) {
  const full = value.length >= MAX_QUESTIONS;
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
    onChange([...value, { id: newId(), label: "", type: "text", options: [], required: false }]);

  const duplicate = (index: number) => {
    const copy = { ...value[index], id: newId(), label: `${value[index].label} (עותק)`, options: [...value[index].options] };
    onChange([...value.slice(0, index + 1), copy, ...value.slice(index + 1)]);
  };

  return (
    <div className="space-y-3">
      {!questionsOnly && (
        <>
      <FixedField label="שם מלא" />
      <FixedField label="טלפון" />
      {hideEmail ? (
        <button
          type="button"
          onClick={() => onHideEmailChange?.(false)}
          className="w-full rounded-xl border border-dashed border-gray-300 px-3 py-2.5 text-sm text-gray-600 text-right"
        >
          + להחזיר את שדה האימייל
        </button>
      ) : (
        <FixedField
          label="אימייל (לא חובה)"
          action={
            <button type="button" className={smallButton} onClick={() => onHideEmailChange?.(true)}>
              הסרה
            </button>
          }
        />
      )}
      <FixedField label="דרך מי הגעת אלינו?" />
        </>
      )}

      {value.map((q, i) => (
        <div key={q.id} className="rounded-xl border border-gray-200 border-s-4 bg-white p-3 space-y-3" style={{ borderInlineStartColor: "var(--brand-accent, #00739a)" }}>
          <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
            <input
              className={input}
              value={q.label}
              maxLength={MAX_LABEL}
              placeholder="כתבו את השאלה"
              aria-label={`נוסח שאלה ${i + 1}`}
              onChange={(e) => update(i, { label: e.target.value })}
            />
            <select
              className="h-11 px-3 rounded-lg border border-gray-200 bg-white text-sm"
              value={q.type}
              aria-label={`סוג שאלה ${i + 1}`}
              onChange={(e) => {
                const type = e.target.value as QuestionType;
                const options = type === "text" ? [] : q.options.length ? q.options : ["", ""];
                update(i, { type, options });
              }}
            >
              {(Object.keys(QUESTION_TYPE_LABEL) as QuestionType[]).map((t) => (
                <option key={t} value={t}>
                  {QUESTION_TYPE_LABEL[t]}
                </option>
              ))}
            </select>
          </div>

          {q.type !== "text" && (
            <div className="space-y-2">
              {q.options.map((option, n) => (
                <div key={n} className="flex items-center gap-2">
                  <span className="text-gray-400">
                    <Icon name={q.type === "single" ? "radio_button_unchecked" : "check_box_outline_blank"} />
                  </span>
                  <input
                    className={input}
                    value={option}
                    maxLength={MAX_OPTION}
                    placeholder={`אפשרות ${n + 1}`}
                    aria-label={`שאלה ${i + 1}, אפשרות ${n + 1}`}
                    onChange={(e) => update(i, { options: q.options.map((o, m) => (m === n ? e.target.value : o)) })}
                  />
                  <button
                    type="button"
                    aria-label={`מחיקת אפשרות ${n + 1}`}
                    disabled={q.options.length <= 2}
                    onClick={() => update(i, { options: q.options.filter((_, m) => m !== n) })}
                    className={smallButton}
                  >
                    <Icon name="close" />
                  </button>
                </div>
              ))}
              {q.options.length < MAX_OPTIONS && (
                <button
                  type="button"
                  onClick={() => update(i, { options: [...q.options, ""] })}
                  className="text-sm font-semibold text-gray-600 underline"
                >
                  + הוספת אפשרות
                </button>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 border-t border-gray-100 pt-3">
            {!questionsOnly && (
              <span className="inline-flex items-center gap-2 text-sm text-gray-700">
                חובה
                <Switch label={`שאלה ${i + 1} חובה`} checked={q.required} onChange={(required) => update(i, { required })} />
              </span>
            )}
            <span className="ms-auto inline-flex gap-1">
              <button type="button" aria-label="הזזה למעלה" title="הזזה למעלה" disabled={i === 0} onClick={() => move(i, -1)} className={smallButton}>
                <Icon name="arrow_upward" />
              </button>
              <button type="button" aria-label="הזזה למטה" title="הזזה למטה" disabled={i === value.length - 1} onClick={() => move(i, 1)} className={smallButton}>
                <Icon name="arrow_downward" />
              </button>
              <button type="button" aria-label={`שכפול שאלה ${i + 1}`} title="שכפול" disabled={full} onClick={() => duplicate(i)} className={smallButton}>
                <Icon name="content_copy" />
              </button>
              <button type="button" aria-label={`מחיקת שאלה ${i + 1}`} title="מחיקה" onClick={() => onChange(value.filter((_, j) => j !== i))} className={smallButton}>
                <Icon name="delete" />
              </button>
            </span>
          </div>
        </div>
      ))}

      <button
        type="button"
        onClick={add}
        disabled={full}
        className="w-full h-11 rounded-xl border border-dashed border-gray-300 bg-white text-sm font-semibold text-gray-900 disabled:opacity-50"
      >
        + הוספת שאלה {full ? `(עד ${MAX_QUESTIONS})` : ""}
      </button>

      {!questionsOnly && <FixedField label="שנת לידה" />}
    </div>
  );
}
