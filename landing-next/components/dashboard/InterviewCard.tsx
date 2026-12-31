"use client";

import { useCallback } from "react";
import { useToast } from "@/components/ui/Toast";
import { Choice, TextField, muted, strong, type Save } from "@/components/followups/fields";
import type { CustomQuestion } from "@/lib/landings/custom-questions";
import { NOTES_KEY } from "@/lib/landings/interview-answers";

/**
 * One person's interview, filled in by all the activity's guides together: each box saves by
 * itself, a colleague's words show up without refreshing, and nobody overwrites without knowing.
 */
export function InterviewCard({
  landingId,
  registrationId,
  questions,
  answers,
  reload,
}: {
  landingId: string;
  registrationId: string;
  questions: CustomQuestion[];
  answers: Record<string, string>;
  reload: () => Promise<unknown>;
}) {
  const { toast } = useToast();

  const put = useCallback(
    async (key: string, value: string, base: string, force?: boolean) => {
      try {
        const res = await fetch(`/api/landings/${encodeURIComponent(landingId)}/interview/record`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ registrationId, key, value, base, force }),
          keepalive: true,
        });
        const j = await res.json().catch(() => ({}));
        if (res.status === 409) return { ok: false, conflict: true, current: j.current as string };
        return { ok: res.ok && j.success === true };
      } catch {
        return { ok: false };
      }
    },
    [landingId, registrationId]
  );

  const textSave =
    (key: string): Save =>
    (value, base, force) =>
      put(key, String(value ?? ""), String(base ?? ""), force);

  const pick = async (key: string, value: string) => {
    const r = await put(key, value, answers[key] ?? "");
    if (!r.ok) toast(r.conflict ? "מדריך אחר עדכן בינתיים. מוצג מה שנשמר אצלו" : "השמירה נכשלה", "error");
    await reload();
  };

  return (
    <div className="space-y-4">
      {questions.map((q) =>
        q.type === "text" ? (
          <TextField key={q.id} label={q.label} value={answers[q.id] ?? null} save={textSave(q.id)} />
        ) : (
          <div key={q.id} className="space-y-1" role="group" aria-label={q.label}>
            <span className="block text-sm font-semibold" style={strong}>{q.label}</span>
            <div className="flex flex-wrap gap-2">
              {q.options.map((o) => {
                const chosen = (answers[q.id] ?? "").split(", ").filter(Boolean);
                const on = q.type === "multi" ? chosen.includes(o) : answers[q.id] === o;
                const next = q.type === "multi" ? q.options.filter((x) => (x === o ? !on : chosen.includes(x))).join(", ") : on ? "" : o;
                return (
                  <Choice key={o} on={on} onClick={() => void pick(q.id, next)}>{o}</Choice>
                );
              })}
            </div>
          </div>
        )
      )}
      <TextField label="הערות על המועמד/ת (אפשר לערוך בכל זמן)" value={answers[NOTES_KEY] ?? null} save={textSave(NOTES_KEY)} />
      <p className="text-xs" style={muted}>
        כתבו מה נאמר ומה ראיתם. בלי אבחנות, תרופות, שמות מטפלים או פרטי משפחה.
      </p>
    </div>
  );
}
