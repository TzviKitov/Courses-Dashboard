"use client";

import { useState } from "react";
import { CustomQuestionsEditor } from "@/components/course/CustomQuestionsEditor";
import type { CustomQuestion, QuestionType } from "@/lib/landings/custom-questions";
import { answerText, type Participant, type StageQuestion } from "@/lib/followups/model";
import { Choice, TextField, border, muted, strong, type Save } from "./fields";

/** The guides' own questions on a participant card, and adding one on the spot. */
export function StageQuestions({
  person,
  questions,
  save,
  choose,
  add,
  remove,
}: {
  person: Participant;
  questions: StageQuestion[];
  save: (questionId: string) => Save;
  choose: (questionId: string, value: string) => void;
  add: (question: { label: string; type: QuestionType; options: string[] }, forEveryone: boolean) => Promise<boolean>;
  remove: (question: StageQuestion) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [drafts, setDrafts] = useState<CustomQuestion[]>([]);
  const [everyone, setEveryone] = useState(true);
  const [busy, setBusy] = useState(false);

  const start = () => {
    setDrafts([{ id: "new", label: "", type: "text", options: [], required: false }]);
    setAdding(true);
  };

  const submit = async () => {
    setBusy(true);
    let left = drafts.filter((q) => q.label.trim());
    while (left.length) {
      const { label, type, options } = left[0];
      if (!(await add({ label, type, options }, everyone))) break;
      left = left.slice(1);
    }
    setBusy(false);
    setDrafts(left);
    if (!left.length) setAdding(false);
  };

  return (
    <div className="space-y-4">
      {questions.map((q) => {
        const value = person.answers?.[q.id] ?? "";
        const chosen = value.split("\n").filter(Boolean);
        return (
          <div key={q.id} className="space-y-1">
            {q.type === "text" ? (
              <TextField label={q.label} value={value || null} save={save(q.id)} />
            ) : (
              <div className="space-y-1" role="group" aria-label={q.label}>
                <div className="text-sm font-semibold" style={strong}>{q.label}</div>
                <div className="flex flex-wrap gap-2">
                  {q.options.map((o) => {
                    const on = chosen.includes(o);
                    const next = q.type === "multi" ? q.options.filter((x) => (x === o ? !on : chosen.includes(x))) : on ? [] : [o];
                    return (
                      <Choice key={o} on={on} onClick={() => choose(q.id, next.join("\n"))}>{o}</Choice>
                    );
                  })}
                </div>
                {value && <span className="sr-only">{answerText(value)}</span>}
              </div>
            )}
            <button type="button" className="min-h-8 text-xs underline" style={muted} onClick={() => remove(q)}>
              הסרת השאלה{q.only ? " (רק כאן)" : " (מכולם)"}
            </button>
          </div>
        );
      })}

      {!adding ? (
        <button type="button" className="av-btn av-btn-ghost w-full" onClick={start}>+ הוספת שאלה</button>
      ) : (
        <div className="space-y-3 rounded-xl border p-3" style={border}>
          <CustomQuestionsEditor value={drafts} onChange={setDrafts} questionsOnly />
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="למי השאלה">
            <Choice on={everyone} onClick={() => setEveryone(true)}>לכולם</Choice>
            <Choice on={!everyone} onClick={() => setEveryone(false)}>רק ל{person.full_name}</Choice>
          </div>
          <div className="flex gap-2">
            <button type="button" className="av-btn av-btn-primary" disabled={busy || !drafts.some((q) => q.label.trim())} onClick={() => void submit()}>שמירת השאלות</button>
            <button type="button" className="av-btn av-btn-ghost" onClick={() => setAdding(false)}>ביטול</button>
          </div>
        </div>
      )}
    </div>
  );
}
