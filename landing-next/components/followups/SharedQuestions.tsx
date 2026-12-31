"use client";

import { useState } from "react";
import { CustomQuestionsEditor } from "@/components/course/CustomQuestionsEditor";
import { useToast } from "@/components/ui/Toast";
import { unusableQuestionMessage, type CustomQuestion } from "@/lib/landings/custom-questions";
import { muted, panel, strong } from "./fields";

const plain = (list: CustomQuestion[]) => list.map(({ id, label, type, options, required }) => ({ id, label, type, options, required }));

/**
 * The questions everyone gets in one tab: added, edited and removed right there, then saved.
 * `known` is what the editor started from, so a question a colleague added meanwhile stays.
 */
export function SharedQuestions({
  title,
  hint,
  saved,
  onSave,
}: {
  title: string;
  hint: string;
  saved: CustomQuestion[];
  onSave: (questions: CustomQuestion[], known: string[]) => Promise<boolean>;
}) {
  const { toast } = useToast();
  const key = JSON.stringify(plain(saved));
  const [base, setBase] = useState(key);
  const [draft, setDraft] = useState<CustomQuestion[]>(() => plain(saved));
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(draft) !== base;

  // nothing being edited: follow what is stored
  if (!dirty && key !== base) {
    setBase(key);
    setDraft(plain(saved));
  }

  const save = async () => {
    const problem = unusableQuestionMessage(draft);
    if (problem) {
      toast(problem, "error");
      return;
    }
    setBusy(true);
    const known = (JSON.parse(base) as CustomQuestion[]).map((q) => q.id);
    if (await onSave(draft, known)) {
      setBase(JSON.stringify(draft));
      toast("השאלות נשמרו", "success");
    }
    setBusy(false);
  };

  return (
    <section className="rounded-2xl border p-4 space-y-3" style={panel} aria-label={title}>
      <div>
        <h3 className="font-bold" style={strong}>{title}</h3>
        <p className="text-sm" style={muted}>{hint}</p>
      </div>
      <CustomQuestionsEditor value={draft} onChange={setDraft} questionsOnly />
      {dirty && (
        <div className="flex gap-2">
          <button type="button" className="av-btn av-btn-primary" disabled={busy} onClick={() => void save()}>{busy ? "שומר…" : "שמירת השאלות"}</button>
          <button type="button" className="av-btn av-btn-ghost" disabled={busy} onClick={() => setDraft(JSON.parse(base))}>ביטול</button>
        </div>
      )}
    </section>
  );
}
