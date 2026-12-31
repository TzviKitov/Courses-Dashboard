"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { CustomQuestion } from "@/lib/landings/custom-questions";
import { MAX_INTERVIEW_ANSWER, NOTES_KEY } from "@/lib/landings/interview-answers";

const field = "w-full px-3 py-2.5 rounded-lg border bg-white text-sm";
const border = { borderColor: "var(--brand-border)" };

/**
 * One person's interview: the guide's questions, filled in while talking. Saved by itself a
 * moment after typing stops, and again when the card is closed.
 */
export function InterviewCard({
  landingId,
  registrationId,
  questions,
  initial,
  onClose,
}: {
  landingId: string;
  registrationId: string;
  questions: CustomQuestion[];
  initial: Record<string, string>;
  onClose: () => void;
}) {
  const [answers, setAnswers] = useState<Record<string, string>>(initial);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const latest = useRef(initial);
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // one save at a time, so an older answer can never land after a newer one
  const queue = useRef<Promise<boolean>>(Promise.resolve(true));

  const save = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    queue.current = queue.current.then(async () => {
      if (!dirty.current) return true;
      dirty.current = false;
      setStatus("saving");
      try {
        const res = await fetch(`/api/landings/${encodeURIComponent(landingId)}/interview/record`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ registrationId, answers: latest.current }),
          keepalive: true,
        });
        if (!res.ok) throw new Error();
        setStatus("saved");
        return true;
      } catch {
        dirty.current = true;
        setStatus("error");
        return false;
      }
    });
    return queue.current;
  }, [landingId, registrationId]);

  const set = (key: string, value: string) => {
    latest.current = { ...latest.current, [key]: value };
    dirty.current = true;
    setAnswers(latest.current);
    setStatus("idle");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void save(), 800);
  };

  // leaving the page or the card must not lose the last words
  useEffect(() => {
    const flush = () => void save();
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      void save();
    };
  }, [save]);

  const close = async () => {
    if ((await save()) || confirm("התשובות האחרונות לא נשמרו. לסגור בכל זאת?")) onClose();
  };

  const textarea = (key: string, label: string) => (
    <label key={key} className="block space-y-1">
      <span className="block text-sm font-semibold" style={{ color: "var(--brand-text)" }}>{label}</span>
      <textarea className={field} style={border} rows={3} maxLength={MAX_INTERVIEW_ANSWER} value={answers[key] ?? ""} onChange={(e) => set(key, e.target.value)} />
    </label>
  );

  return (
    <div className="space-y-4">
      {questions.length === 0 && (
        <p className="text-sm" style={{ color: "var(--brand-text-muted)" }}>
          שאלות קבועות לכל המועמדים מגדירים בעריכת המענה. כאן אפשר לכתוב הערות.
        </p>
      )}
      {questions.map((q) =>
        q.type === "text" ? (
          textarea(q.id, q.label)
        ) : (
          <div key={q.id} className="space-y-1" role="group" aria-label={q.label}>
            <span className="block text-sm font-semibold" style={{ color: "var(--brand-text)" }}>{q.label}</span>
            <div className="flex flex-wrap gap-2">
              {q.options.map((o) => {
                const chosen = (answers[q.id] ?? "").split(", ").filter(Boolean);
                const on = q.type === "multi" ? chosen.includes(o) : answers[q.id] === o;
                const next = q.type === "multi" ? q.options.filter((x) => (x === o ? !on : chosen.includes(x))).join(", ") : on ? "" : o;
                return (
                  <button key={o} type="button" aria-pressed={on} onClick={() => set(q.id, next)} className="h-11 px-4 rounded-lg border text-sm font-semibold" style={{ borderColor: on ? "var(--brand-accent)" : "var(--brand-border)", background: on ? "var(--brand-accent)" : "#fff", color: on ? "#fff" : "#2B2418" }}>
                    {o}
                  </button>
                );
              })}
            </div>
          </div>
        )
      )}
      {textarea(NOTES_KEY, "הערות על המועמד/ת (אפשר לערוך בכל זמן)")}
      <p className="text-xs" style={{ color: "var(--brand-text-muted)" }}>
        כתבו מה נאמר ומה ראיתם. בלי אבחנות, תרופות, שמות מטפלים או פרטי משפחה.
      </p>
      <p className="text-sm" role="status" style={{ color: status === "error" ? "#B3261E" : "var(--brand-text-muted)" }}>
        {status === "saving" ? "שומר…" : status === "saved" ? "✓ נשמר" : status === "error" ? "השמירה נכשלה, ננסה שוב כשתמשיכו לכתוב" : "נשמר אוטומטית"}
      </p>
      <button type="button" className="av-btn av-btn-primary w-full" onClick={() => void close()}>סיום וחזרה לרשימה</button>
    </div>
  );
}
