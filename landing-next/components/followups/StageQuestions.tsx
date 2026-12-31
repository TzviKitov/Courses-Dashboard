"use client";

import { useState } from "react";
import { MAX_LABEL, QUESTION_TYPE_LABEL, type QuestionType } from "@/lib/landings/custom-questions";
import { answerText, type Participant, type StageQuestion } from "@/lib/followups/model";
import { Choice, TextField, border, muted, strong, type Save } from "./fields";

const input = "w-full h-11 rounded-lg border bg-white px-3 text-base";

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
  const [label, setLabel] = useState("");
  const [type, setType] = useState<QuestionType>("text");
  const [options, setOptions] = useState("");
  const [everyone, setEveryone] = useState(true);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    const ok = await add({ label, type, options: type === "text" ? [] : options.split(",").map((o) => o.trim()).filter(Boolean) }, everyone);
    setBusy(false);
    if (!ok) return;
    setAdding(false);
    setLabel("");
    setOptions("");
    setType("text");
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
        <button type="button" className="av-btn av-btn-ghost w-full" onClick={() => setAdding(true)}>+ הוספת שאלה</button>
      ) : (
        <div className="space-y-2 rounded-xl border p-3" style={border}>
          <input className={input} style={{ ...border, ...strong }} aria-label="השאלה החדשה" placeholder="כתבו את השאלה" maxLength={MAX_LABEL} value={label} onChange={(e) => setLabel(e.target.value)} />
          <select className={input} style={{ ...border, ...strong }} aria-label="סוג תשובה" value={type} onChange={(e) => setType(e.target.value as QuestionType)}>
            {(Object.keys(QUESTION_TYPE_LABEL) as QuestionType[]).map((t) => <option key={t} value={t}>{QUESTION_TYPE_LABEL[t]}</option>)}
          </select>
          {type !== "text" && (
            <input className={input} style={{ ...border, ...strong }} aria-label="אפשרויות" placeholder="אפשרויות, מופרדות בפסיק" value={options} onChange={(e) => setOptions(e.target.value)} />
          )}
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="למי השאלה">
            <Choice on={everyone} onClick={() => setEveryone(true)}>לכולם</Choice>
            <Choice on={!everyone} onClick={() => setEveryone(false)}>רק ל{person.full_name}</Choice>
          </div>
          <div className="flex gap-2">
            <button type="button" className="av-btn av-btn-primary" disabled={busy || !label.trim()} onClick={() => void submit()}>הוספה</button>
            <button type="button" className="av-btn av-btn-ghost" onClick={() => setAdding(false)}>ביטול</button>
          </div>
        </div>
      )}
    </div>
  );
}
