"use client";

import { useEffect, useRef, useState } from "react";
import { MAX_TEXT } from "@/lib/followups/model";

/** Saves one value; `base` is what was on screen before the change. */
export type Save = (value: unknown, base: unknown, force?: boolean) => Promise<{ ok: boolean; conflict?: boolean; current?: unknown }>;

export const border = { borderColor: "var(--brand-border)" };
export const panel = { background: "var(--brand-surface)", ...border };
export const muted = { color: "var(--brand-text-muted)" };
export const strong = { color: "var(--brand-text)" };

export function Choice({ on, tone = "accent", children, ...rest }: { on: boolean; tone?: "accent" | "yes" | "no" } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const color = tone === "yes" ? "#2E6B3A" : tone === "no" ? "#A33A1F" : "var(--brand-accent)";
  return (
    <button
      type="button"
      aria-pressed={on}
      {...rest}
      className={`min-h-11 rounded-lg border px-4 text-sm font-semibold disabled:opacity-50 ${rest.className ?? ""}`}
      style={{ borderColor: on ? color : "var(--brand-border)", background: on ? color : "#fff", color: on ? "#fff" : "#2B2418" }}
    >
      {children}
    </button>
  );
}

/**
 * A free text that saves itself a moment after typing stops. While it is not being edited it
 * follows what others write; if both changed it, the writer chooses, nothing is lost.
 */
export function TextField({ label, value, save, rows = 3 }: { label: string; value: string | null; save: Save; rows?: number }) {
  const [draft, setDraft] = useState(value ?? "");
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [theirs, setTheirs] = useState<string | null>(null);
  const base = useRef(value ?? "");
  // what is stored, for the screen (the ref is for the timers)
  const [saved, setSaved] = useState(value ?? "");
  const latest = useRef(value ?? "");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const saveRef = useRef(save);

  useEffect(() => {
    saveRef.current = save;
  });

  // someone else's change shows up, unless this box has unsaved typing
  const [seen, setSeen] = useState(value ?? "");
  if ((value ?? "") !== seen) {
    setSeen(value ?? "");
    if (draft === saved && theirs === null) {
      setSaved(value ?? "");
      setDraft(value ?? "");
    }
  }
  useEffect(() => {
    base.current = saved;
    latest.current = draft;
  }, [saved, draft]);

  const flush = (force = false) => {
    if (timer.current) clearTimeout(timer.current);
    queue.current = queue.current.then(async () => {
      const next = latest.current;
      if (!force && next === base.current) return;
      setStatus("saving");
      const r = await saveRef.current(next, base.current, force);
      if (r.ok) {
        base.current = next;
        setSaved(next);
        setTheirs(null);
        setStatus("saved");
      } else if (r.conflict) {
        setTheirs(String(r.current ?? ""));
        setStatus("idle");
      } else setStatus("error");
    });
  };
  const flushRef = useRef(flush);
  useEffect(() => {
    flushRef.current = flush;
  });
  // closing the card, refreshing or closing the tab must not lose the last words
  useEffect(() => {
    const now = () => flushRef.current();
    // and what did not go through is sent again when the network or the sign in is back
    window.addEventListener("pagehide", now);
    window.addEventListener("online", now);
    window.addEventListener("focus", now);
    return () => {
      window.removeEventListener("pagehide", now);
      window.removeEventListener("online", now);
      window.removeEventListener("focus", now);
      now();
    };
  }, []);

  const type = (next: string) => {
    latest.current = next;
    setDraft(next);
    setStatus("idle");
    if (timer.current) clearTimeout(timer.current);
    if (theirs === null) timer.current = setTimeout(() => flushRef.current(), 1000);
  };

  return (
    <div className="space-y-2">
      <label className="block space-y-1">
        <span className="block text-sm font-semibold" style={strong}>{label}</span>
        <textarea className="w-full rounded-lg border bg-white px-3 py-2.5 text-base" style={{ ...border, ...strong }} rows={rows} maxLength={MAX_TEXT} value={draft} onChange={(e) => type(e.target.value)} onBlur={() => theirs === null && flush()} />
      </label>
      {theirs !== null && (
        <div role="alert" className="rounded-lg border p-3 text-sm space-y-2" style={{ borderColor: "#E0B100", background: "#FFF6D6", color: "#5A4500" }}>
          <p>מישהו אחר שינה את זה בינתיים. אצלו כתוב:</p>
          <p className="whitespace-pre-line font-semibold">{theirs || "(ריק)"}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="av-btn av-btn-primary" onClick={() => flush(true)}>לשמור את שלי</button>
            <button
              type="button"
              className="av-btn av-btn-ghost"
              onClick={() => {
                base.current = latest.current = theirs;
                setDraft(theirs);
                setSaved(theirs);
                setTheirs(null);
              }}
            >
              לקחת את שלהם
            </button>
          </div>
        </div>
      )}
      <div className="flex items-center gap-3">
        <button type="button" className="av-btn av-btn-ghost" disabled={draft === saved || theirs !== null} onClick={() => flush()}>שמירה</button>
        <span role="status" className="text-sm" style={{ color: status === "error" ? "#B3261E" : "var(--brand-text-muted)" }}>
          {status === "saving" ? "שומר…" : status === "saved" ? "✓ נשמר" : status === "error" ? "השמירה נכשלה" : ""}
        </span>
      </div>
    </div>
  );
}
