"use client";

import { useCallback, useEffect, useState } from "react";
import { useToast } from "@/components/ui/Toast";
import { InterviewCalendarEditor } from "@/components/dashboard/InterviewCalendarEditor";
import { InterviewCard } from "@/components/dashboard/InterviewCard";
import { SharedQuestions } from "@/components/followups/SharedQuestions";
import { formatSlot } from "@/lib/landings/interview-time";
import type { CustomQuestion } from "@/lib/landings/custom-questions";

interface Person {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  slotId: string | null;
  unavailable: boolean;
  unavailableNote: string | null;
  answers: Record<string, string>;
  registration: { label: string; value: string }[];
  history: string[];
  acceptance: "accepted" | "rejected" | null;
}
interface Slot {
  id: string;
  startsAt: string;
  endsAt: string;
  booked: boolean;
  registrationId: string | null;
  approved: boolean;
}
interface Data {
  enabled: boolean;
  tableReady: boolean;
  canSeeAnswers: boolean;
  questions: CustomQuestion[];
  people: Person[];
  slots: Slot[];
}
const border = { borderColor: "var(--brand-border)" };
const panel = { background: "var(--brand-surface)", ...border };
const muted = { color: "var(--brand-text-muted)" };

function Chip({ bg, color = "#2B2418", children }: { bg: string; color?: string; children: React.ReactNode }) {
  return <span className="inline-block shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold" style={{ background: bg, color }}>{children}</span>;
}

/** The activity's interview calendar and everyone's time in it, with the actions on a time. */
export function useInterview(landingId: string) {
  const { toast } = useToast();
  const [data, setData] = useState<Data | null>(null);
  const [busy, setBusy] = useState(false);
  const base = `/api/landings/${encodeURIComponent(landingId)}/interview`;

  const load = useCallback(async (quiet = false) => {
    try {
      const j = await (await fetch(base, { cache: "no-store" })).json();
      if (!j.success) throw new Error(j.error);
      setData(j);
      return j as Data;
    } catch (e) {
      if (!quiet) toast(e instanceof Error && e.message ? e.message : "לא ניתן לטעון", "error");
      return null;
    }
  }, [base, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const act = async (body: { action: "approve" | "assign" | "release"; slotId?: string; registrationId?: string; date?: string; time?: string }, done: string) => {
    const res = await fetch(`${base}/action`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || !j.success) {
      toast(j.error || "הפעולה נכשלה", "error");
      return false;
    }
    const mail = j.email as { guide: boolean; youth: string } | null;
    const notes = mail
      ? [
          mail.guide ? "" : "הזימון למייל שלך לא נשלח",
          mail.youth === "no_email" ? "אין לנרשם מייל, כדאי לעדכן בטלפון" : mail.youth === "failed" ? "הזימון לנרשם לא נשלח" : "",
        ].filter(Boolean)
      : [];
    toast(notes.length ? `${done}. ${notes.join(". ")}` : done, notes.length ? "error" : "success");
    return true;
  };

  const run = async (work: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    try {
      await work();
      await load();
    } finally {
      setBusy(false);
    }
  };

  const cancel = (s: Slot, person: Person) => {
    if (!confirm(`לבטל את המועד של ${person.name}? הוא יחזור להיות פנוי.`)) return;
    void run(() => act({ action: "release", slotId: s.id }, "המועד בוטל"));
  };

  const saveQuestions = async (questions: CustomQuestion[]) => {
    const res = await fetch(`${base}/questions`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ questions }) }).catch(() => null);
    if (!res?.ok) {
      toast("השאלות לא נשמרו. נסו שוב.", "error");
      return false;
    }
    await load();
    return true;
  };

  const booked = (data?.slots ?? []).filter((s) => s.registrationId && data!.people.some((p) => p.id === s.registrationId));
  const slotOf = (registrationId: string) => booked.find((s) => s.registrationId === registrationId);

  /** The line under a name in the list: when the interview is, or why there is none. */
  const timeText = (registrationId: string) => {
    const person = data?.people.find((p) => p.id === registrationId);
    if (!data || !person) return "";
    const slot = slotOf(registrationId);
    if (slot) return `ראיון ${formatSlot(slot.startsAt)}${slot.approved || Date.parse(slot.startsAt) <= Date.now() ? "" : " (לאישור)"}`;
    if (!data.enabled) return "";
    return person.unavailable ? "אף מועד לא מתאים" : "עוד לא נבחר מועד";
  };

  return { data, busy, load, act, run, cancel, saveQuestions, booked, slotOf, timeText };
}

type Interview = ReturnType<typeof useInterview>;

/** Above the list in the acceptance tab: on or off, the open times, the questions, and what waits for approval. */
export function InterviewSetup({ landingId, interview, open }: { landingId: string; interview: Interview; open: (registrationId: string) => void }) {
  const { data, busy, run, act, load } = interview;
  const [now] = useState(() => Date.now());
  if (!data) return <p className="text-sm" style={muted}>טוען…</p>;
  const byId = new Map(data.people.map((p) => [p.id, p]));
  const pending = interview.booked.filter((s) => !s.approved && Date.parse(s.startsAt) > now);

  return (
    <div className="space-y-4">
      {!data.tableReady && (
        <p role="alert" className="text-sm rounded-lg border p-3" style={{ borderColor: "#E0B100", background: "#FFF6D6", color: "#5A4500" }}>
          אישור ראיונות ושאלות עוד לא הופעלו בבסיס הנתונים. פנו למנהל המערכת.
        </p>
      )}
      <InterviewCalendarEditor landingId={landingId} onSaved={() => void load()} />

      {data.enabled && data.canSeeAnswers && (
        <SharedQuestions title="השאלות בראיון" hint="אותן שאלות לכל המועמדים. רק המדריכים רואים אותן." saved={data.questions} onSave={interview.saveQuestions} />
      )}

      {pending.length > 0 && (
        <section className="space-y-3 rounded-2xl border p-4" style={panel}>
          <h3 className="font-bold" style={{ color: "var(--brand-text)" }}>מועדים שמחכים לאישורך ({pending.length})</h3>
          {pending.map((s) => {
            const person = byId.get(s.registrationId!)!;
            return (
              <div key={s.id} className="flex flex-wrap items-center gap-2">
                <div className="min-w-0 flex-1">
                  <div className="font-bold" style={{ color: "var(--brand-text)" }}>{person.name}</div>
                  <div className="text-sm" style={muted}>{formatSlot(s.startsAt)}</div>
                </div>
                <button type="button" disabled={busy} className="av-btn av-btn-primary" onClick={() => void run(() => act({ action: "approve", slotId: s.id }, "הראיון אושר"))}>לאשר</button>
                <button type="button" className="av-btn av-btn-ghost" onClick={() => open(person.id)}>לפתוח</button>
              </div>
            );
          })}
          {pending.length > 1 && (
            <button
              type="button"
              disabled={busy}
              className="av-btn av-btn-primary w-full"
              onClick={() => {
                if (!confirm(`לאשר ${pending.length} ראיונות ולשלוח זימונים?`)) return;
                void run(async () => {
                  for (const s of pending) await act({ action: "approve", slotId: s.id }, `${byId.get(s.registrationId!)!.name}: אושר`);
                });
              }}
            >
              לאשר את כולם
            </button>
          )}
          <p className="text-xs" style={muted}>אישור שולח זימון ליומן אליך, ולנרשם אם השאיר מייל.</p>
        </section>
      )}
    </div>
  );
}

/** Inside one person's card: the interview time, and the interview itself. */
export function InterviewPerson({ landingId, registrationId, interview }: { landingId: string; registrationId: string; interview: Interview }) {
  const { data, busy, run, act, cancel, load } = interview;
  const [picking, setPicking] = useState(false);
  const [custom, setCustom] = useState({ date: "", time: "" });
  // the card is only shown with answers read now, so typing never overwrites a colleague's
  const [fresh, setFresh] = useState(false);
  const [now] = useState(() => Date.now());
  useEffect(() => {
    let alive = true;
    void load().then((d) => alive && d && setFresh(true));
    // what a colleague writes or books shows up by itself
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void load(true);
    }, 5000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [load]);

  const person = data?.people.find((p) => p.id === registrationId);
  if (!data || !person || !fresh) return <p className="text-sm" style={muted}>טוען…</p>;
  const slot = interview.slotOf(person.id);
  const upcoming = slot && Date.parse(slot.startsAt) > now ? slot : undefined;
  if (!data.enabled && !slot && Object.keys(person.answers).length === 0) return null;
  const free = data.slots.filter((s) => !s.booked && Date.parse(s.startsAt) > now);
  const days = new Map<string, Slot[]>();
  for (const s of free) {
      const day = formatSlot(s.startsAt).split(",")[0];
      days.set(day, [...(days.get(day) ?? []), s]);
    }

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border p-4 space-y-3" style={panel}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-bold" style={{ color: "var(--brand-text)" }}>ראיון</h3>
            <p className="text-sm" style={muted}>
              {slot ? formatSlot(slot.startsAt) : person.unavailable ? "אף מועד לא מתאים" : "עוד לא נבחר מועד"}
              {person.unavailableNote ? ` · "${person.unavailableNote}"` : ""}
            </p>
          </div>
          {upcoming && (upcoming.approved ? <Chip bg="#2E6B3A" color="#fff">אושר</Chip> : <Chip bg="#F6D58A">לאישור</Chip>)}
        </div>
        <div className="flex flex-wrap gap-2">
          {upcoming && !upcoming.approved && (
            <button type="button" disabled={busy} className="av-btn av-btn-primary" onClick={() => void run(() => act({ action: "approve", slotId: upcoming.id }, "הראיון אושר"))}>לאשר</button>
          )}
          <button type="button" className="av-btn av-btn-ghost" aria-expanded={picking} onClick={() => setPicking((x) => !x)}>{slot ? "שינוי מועד" : "קביעת מועד"}</button>
          {upcoming && <button type="button" disabled={busy} className="av-btn av-btn-ghost" onClick={() => cancel(upcoming, person)}>ביטול מועד</button>}
        </div>
        {picking && (
          <div>
            <p className="mb-3 text-sm" style={muted}>בחירה במועד מאשרת אותו ושולחת זימון למייל.</p>
          {days.size === 0 && <p className="mb-4 text-sm" style={muted}>אין מועדים פנויים ביומן. אפשר לקבוע מועד למטה.</p>}
          {[...days].map(([day, list]) => (
            <div key={day} className="mb-4">
              <div className="mb-2 text-sm font-semibold" style={{ color: "var(--brand-text)" }}>{day}</div>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                {list.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    disabled={busy}
                    className="h-11 rounded-lg border bg-white text-sm font-semibold tabular-nums"
                    style={{ ...border, color: "#2B2418" }}
                    onClick={() =>
                      void run(async () => {
                        if (await act({ action: "assign", slotId: s.id, registrationId: person.id }, "המועד נקבע")) setPicking(false);
                      })
                    }
                  >
                    <bdi>{formatSlot(s.startsAt).split(", ")[1]}</bdi>
                  </button>
                ))}
              </div>
            </div>
          ))}
          <div className="rounded-2xl border p-4 space-y-3" style={panel}>
            <div className="font-bold" style={{ color: "var(--brand-text)" }}>מועד שלא ברשימה</div>
            <div className="flex flex-wrap gap-2">
              <input type="date" aria-label="תאריך" value={custom.date} onChange={(e) => setCustom({ ...custom, date: e.target.value })} className="h-11 rounded-lg border bg-white px-3 text-base" style={{ ...border, color: "#2B2418" }} />
              <input type="time" aria-label="שעה" value={custom.time} onChange={(e) => setCustom({ ...custom, time: e.target.value })} className="h-11 rounded-lg border bg-white px-3 text-base" style={{ ...border, color: "#2B2418" }} />
              <button
                type="button"
                disabled={busy || !custom.date || !custom.time}
                className="av-btn av-btn-primary"
                onClick={() =>
                  void run(async () => {
                    if (await act({ action: "assign", registrationId: person.id, ...custom }, "המועד נקבע")) {
                      setCustom({ date: "", time: "" });
                      setPicking(false);
                    }
                  })
                }
              >
                לקבוע
              </button>
            </div>
          </div>
          </div>
        )}
      </section>
      {data.canSeeAnswers && (
        <>
          {person.registration.length > 0 && (
            <details className="mb-4 rounded-2xl border p-4" style={panel} open>
              <summary className="cursor-pointer font-bold" style={{ color: "var(--brand-text)" }}>מה מילאו בהרשמה</summary>
              <dl className="mt-2 space-y-2 text-sm">
                {person.registration.map((d) => (
                  <div key={d.label}>
                    <dt style={muted}>{d.label}</dt>
                    <dd className="whitespace-pre-line" style={{ color: "var(--brand-text)" }}>{d.value}</dd>
                  </div>
                ))}
              </dl>
            </details>
          )}
          {person.history.length > 0 && (
            <details className="mb-4 rounded-2xl border p-4" style={panel}>
              <summary className="cursor-pointer font-bold" style={{ color: "var(--brand-text)" }}>מענים קודמים ({person.history.length})</summary>
              <ul className="mt-2 space-y-1 text-sm" style={{ color: "var(--brand-text)" }}>
                {person.history.map((line, i) => <li key={i}>{line}</li>)}
              </ul>
            </details>
          )}
          <section className="rounded-2xl border p-4" style={panel}>
            <h3 className="mb-3 font-bold" style={{ color: "var(--brand-text)" }}>כרטיס הראיון</h3>
            <InterviewCard key={person.id} landingId={landingId} registrationId={person.id} questions={data.questions} answers={person.answers} reload={load} />
          </section>
        </>
      )}
    </div>
  );
}
