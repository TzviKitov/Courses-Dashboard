"use client";

import { useCallback, useEffect, useState } from "react";
import { useToast } from "@/components/ui/Toast";
import { InterviewCalendarEditor } from "@/components/dashboard/InterviewCalendarEditor";
import { Choice } from "@/components/followups/fields";
import { InterviewCard } from "@/components/dashboard/InterviewCard";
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
type View = { name: "list" } | { name: "card"; id: string } | { name: "pick"; id: string };

const border = { borderColor: "var(--brand-border)" };
const panel = { background: "var(--brand-surface)", ...border };
const muted = { color: "var(--brand-text-muted)" };

function Chip({ bg, color = "#2B2418", children }: { bg: string; color?: string; children: React.ReactNode }) {
  return <span className="inline-block rounded-full px-2.5 py-0.5 text-xs font-bold" style={{ background: bg, color }}>{children}</span>;
}

/**
 * Everything about an activity's interviews on one page, most urgent first: waiting for
 * approval, coming up, without a time, already done, and the settings.
 */
export function InterviewBoard({ landingId }: { landingId: string }) {
  const { toast } = useToast();
  const [data, setData] = useState<Data | null>(null);
  const [view, setView] = useState<View>({ name: "list" });
  const [busy, setBusy] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [custom, setCustom] = useState({ date: "", time: "" });
  const base = `/api/landings/${encodeURIComponent(landingId)}/interview`;

  const load = useCallback(async () => {
    try {
      const j = await (await fetch(base, { cache: "no-store" })).json();
      if (!j.success) throw new Error(j.error);
      setData(j);
      return j as Data;
    } catch (e) {
      toast(e instanceof Error && e.message ? e.message : "לא ניתן לטעון", "error");
      return null;
    }
  }, [base, toast]);

  useEffect(() => {
    // a link from the registrants list opens that person's card
    void load().then((d) => {
      const wanted = new URLSearchParams(window.location.search).get("reg");
      if (wanted && d?.canSeeAnswers && d.people.some((p) => p.id === wanted)) setView({ name: "card", id: wanted });
    });
  }, [load]);

  const go = (next: View) => {
    setView(next);
    window.scrollTo({ top: 0 });
  };
  const back = () => {
    go({ name: "list" });
    void load();
  };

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

  if (!data) return <p className="text-sm" style={muted}>טוען…</p>;

  const byId = new Map(data.people.map((p) => [p.id, p]));
  const now = Date.now();
  const booked = data.slots.filter((s) => s.registrationId && byId.has(s.registrationId));
  const future = booked.filter((s) => Date.parse(s.startsAt) > now);
  const pending = future.filter((s) => !s.approved);
  const coming = future.filter((s) => s.approved);
  const past = booked.filter((s) => Date.parse(s.startsAt) <= now);
  const free = data.slots.filter((s) => !s.booked && Date.parse(s.startsAt) > now);
  const without = data.people.filter((p) => !booked.some((s) => s.registrationId === p.id));
  const whenOf = new Map(booked.map((s) => [s.registrationId!, formatSlot(s.startsAt)]));

  const title = (name: string, onBack = back) => (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 className="text-lg font-bold" style={{ color: "var(--brand-text)" }}>{name}</h2>
      <button type="button" className="av-btn av-btn-ghost" onClick={onBack}>→ חזרה</button>
    </div>
  );

  const cancel = (s: Slot, person: Person) => {
    if (!confirm(`לבטל את המועד של ${person.name}? הוא יחזור להיות פנוי.`)) return;
    void run(() => act({ action: "release", slotId: s.id }, "המועד בוטל"));
  };

  // accepted or not, decided right in the interview; pressing the chosen one clears it
  const decide = (person: Person, value: "accepted" | "rejected") =>
    run(async () => {
      const res = await fetch(`/api/landings/${encodeURIComponent(landingId)}/followup`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target: person.id, field: "acceptance_status", value: person.acceptance === value ? null : value, base: person.acceptance }),
      });
      const j = await res.json().catch(() => ({}));
      if (res.status === 409) toast("מדריך אחר עדכן בינתיים. מוצג מה שנשמר אצלו", "error");
      else if (!res.ok || !j.success) toast(j.error || "השמירה נכשלה", "error");
    });

  if (view.name === "card") {
    const person = byId.get(view.id);
    if (person) {
      const slot = future.find((s) => s.registrationId === person.id);
      return (
        <div>
          <div className="mb-4 rounded-2xl border p-4" style={panel}>
            <h2 className="text-xl font-bold" style={{ color: "var(--brand-text)" }}>{person.name}</h2>
            <p className="text-sm" style={muted}>
              {whenOf.get(person.id) ?? "בלי מועד"} · <a className="underline" href={`tel:${person.phone}`}><bdi>{person.phone}</bdi></a>
            </p>
            <button type="button" className="av-btn av-btn-ghost mt-2" onClick={() => go({ name: "pick", id: person.id })}>
              {whenOf.has(person.id) ? "שינוי מועד" : "קביעת מועד"}
            </button>
            {slot && (
              <button type="button" disabled={busy} className="av-btn av-btn-ghost mt-2 ms-2" onClick={() => cancel(slot, person)}>ביטול ראיון</button>
            )}
          </div>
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
          <InterviewCard key={person.id} landingId={landingId} registrationId={person.id} questions={data.questions} initial={person.answers} onClose={back} />
          <div className="mt-4 rounded-2xl border p-4 space-y-2" style={panel}>
            <div className="font-bold" style={{ color: "var(--brand-text)" }}>התקבל/ה?</div>
            <div className="grid grid-cols-2 gap-2">
              <Choice tone="yes" on={person.acceptance === "accepted"} disabled={busy} onClick={() => void decide(person, "accepted")}>✓ התקבל/ה</Choice>
              <Choice tone="no" on={person.acceptance === "rejected"} disabled={busy} onClick={() => void decide(person, "rejected")}>✗ לא התקבל/ה</Choice>
            </div>
          </div>
        </div>
      );
    }
  }

  if (view.name === "pick") {
    const person = byId.get(view.id);
    const days = new Map<string, Slot[]>();
    for (const s of free) {
      const day = formatSlot(s.startsAt).split(",")[0];
      days.set(day, [...(days.get(day) ?? []), s]);
    }
    if (person) {
      return (
        <div>
          {title(`מועד ל${person.name}`)}
          <p className="mb-4 text-sm" style={muted}>בחירה במועד מאשרת אותו ושולחת זימון למייל.</p>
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
                        if (await act({ action: "assign", slotId: s.id, registrationId: person.id }, "המועד נקבע")) go({ name: "list" });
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
                      go({ name: "list" });
                    }
                  })
                }
              >
                לקבוע
              </button>
            </div>
          </div>
        </div>
      );
    }
  }

  const cardButton = (id: string) =>
    data.canSeeAnswers ? (
      <button type="button" className="av-btn av-btn-ghost" onClick={() => go({ name: "card", id })}>
        {Object.keys(byId.get(id)?.answers ?? {}).length ? "כרטיס ראיון ✓" : "כרטיס ראיון"}
      </button>
    ) : null;

  const row = (s: Slot, chip: React.ReactNode, buttons: (person: Person) => React.ReactNode) => {
    const person = byId.get(s.registrationId!)!;
    return (
      <div key={s.id} className="rounded-2xl border p-4 space-y-3" style={panel}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="font-bold" style={{ color: "var(--brand-text)" }}>{person.name}</div>
            <div className="text-sm" style={muted}>{formatSlot(s.startsAt)} · <bdi>{person.phone}</bdi></div>
          </div>
          {chip}
        </div>
        <div className="flex flex-wrap gap-2">{buttons(person)}</div>
      </div>
    );
  };

  const heading = (text: string) => <h2 className="font-bold" style={{ color: "var(--brand-text)" }}>{text}</h2>;
  const showSettings = settingsOpen || !data.enabled || data.slots.length === 0;

  return (
    <div className="space-y-6">
      {!data.tableReady && (
        <p role="alert" className="text-sm rounded-lg border p-3" style={{ borderColor: "#E0B100", background: "#FFF6D6", color: "#5A4500" }}>
          אישור ראיונות ושאלות עוד לא הופעלו בבסיס הנתונים. פנו למנהל המערכת.
        </p>
      )}

      {data.canSeeAnswers && data.enabled && (
        <a className="av-btn av-btn-ghost w-full" href={`/dashboard/my/${encodeURIComponent(landingId)}/edit#interview-questions`}>
          {data.questions.length ? `שאלות לראיון (${data.questions.length}): עריכה` : "+ הוספת שאלות לראיון"}
        </a>
      )}

      {pending.length > 0 && (
        <section className="space-y-3">
          {heading(`מחכים לאישורך (${pending.length})`)}
          {pending.map((s) =>
            row(s, <Chip bg="#F6D58A">לאישור</Chip>, (p) => (
              <>
                <button type="button" disabled={busy} className="av-btn av-btn-primary" onClick={() => void run(() => act({ action: "approve", slotId: s.id }, "הראיון אושר"))}>לאשר</button>
                <button type="button" disabled={busy} className="av-btn av-btn-ghost" onClick={() => go({ name: "pick", id: p.id })}>שינוי מועד</button>
                <button type="button" disabled={busy} className="av-btn av-btn-ghost" onClick={() => cancel(s, p)}>ביטול מועד</button>
                {cardButton(p.id)}
              </>
            ))
          )}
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

      {coming.length > 0 && (
        <section className="space-y-3">
          {heading(`הראיונות הקרובים (${coming.length})`)}
          {coming.map((s) =>
            row(s, <Chip bg="#2E6B3A" color="#fff">אושר</Chip>, (p) => (
              <>
                {cardButton(p.id)}
                <button type="button" disabled={busy} className="av-btn av-btn-ghost" onClick={() => go({ name: "pick", id: p.id })}>שינוי מועד</button>
                <button type="button" disabled={busy} className="av-btn av-btn-ghost" onClick={() => cancel(s, p)}>ביטול מועד</button>
              </>
            ))
          )}
        </section>
      )}

      {data.enabled && without.length > 0 && (
        <section className="space-y-3">
          {heading(`בלי מועד (${without.length})`)}
          {without.map((p) => (
            <div key={p.id} className="rounded-2xl border p-4 space-y-3" style={panel}>
              <div>
                <span className="font-bold" style={{ color: "var(--brand-text)" }}>{p.name}</span>{" "}
                {p.unavailable ? <Chip bg="#F4D3C8" color="#7A2410">אף מועד לא מתאים</Chip> : <Chip bg="#EEE6CF" color="#5A4E33">לא נבחר מועד</Chip>}
                <div className="text-sm" style={muted}>
                  <a className="underline" href={`tel:${p.phone}`}><bdi>{p.phone}</bdi></a>
                  {p.unavailableNote ? ` · "${p.unavailableNote}"` : ""}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={busy} className="av-btn av-btn-ghost" onClick={() => go({ name: "pick", id: p.id })}>לשבץ</button>
                {cardButton(p.id)}
              </div>
            </div>
          ))}
        </section>
      )}

      {past.length > 0 && (
        <details>
          <summary className="cursor-pointer font-bold" style={{ color: "var(--brand-text)" }}>ראיונות שהיו ({past.length})</summary>
          <div className="mt-3 space-y-3">
            {past.map((s) =>
              row(s, null, (p) => (
                <>
                  {cardButton(p.id)}
                  <button type="button" disabled={busy} className="av-btn av-btn-ghost" onClick={() => go({ name: "pick", id: p.id })}>שינוי מועד</button>
                </>
              ))
            )}
          </div>
        </details>
      )}

      {data.enabled && data.slots.length > 0 && pending.length + coming.length === 0 && (
        <p className="text-sm" style={muted}>אין ראיונות קרובים. {free.length} מועדים פנויים.</p>
      )}

      {!showSettings && (
        <button type="button" className="av-btn av-btn-ghost w-full" onClick={() => setSettingsOpen(true)}>
          ימים ושעות ({free.length} פנויים): עריכה
        </button>
      )}
      {showSettings && <InterviewCalendarEditor landingId={landingId} onSaved={() => void load()} />}
    </div>
  );
}
