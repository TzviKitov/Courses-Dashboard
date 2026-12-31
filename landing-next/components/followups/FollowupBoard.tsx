"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useToast } from "@/components/ui/Toast";
import { NotesGuidance } from "@/components/privacy/NotesGuidance";
import { shrinkForUpload } from "@/lib/images/shrink";
import { hebrewError } from "@/lib/client/hebrew-error";
import {
  OUTCOMES,
  STAGES,
  STAGE_LABEL,
  questionsFor,
  followText,
  inStage,
  stageOrder,
  isFilled,
  type ActivityField,
  type Participant,
  type ParticipantField,
  type StageQuestion,
  type Stage,
} from "@/lib/followups/model";
import type { FollowupState } from "@/lib/followups/store";
import { Choice, TextField, muted, panel, strong, type Save } from "./fields";
import { StageQuestions } from "./StageQuestions";
import { Suppliers } from "./Suppliers";
import { SharedQuestions } from "./SharedQuestions";
import { InterviewPerson, InterviewSetup, useInterview } from "@/components/dashboard/InterviewSection";
import type { QuestionType } from "@/lib/landings/custom-questions";

export interface ProviderHeader {
  title: string;
  areas: string;
  provider: string;
  contact: string;
  phone: string;
  email: string;
}
export interface FileRow {
  id: string;
  registration_id: string;
  file_name: string;
}

function Chip({ bg, color = "#2B2418", children }: { bg: string; color?: string; children: React.ReactNode }) {
  return <span className="inline-block shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold" style={{ background: bg, color }}>{children}</span>;
}

function summary(p: Participant, stage: Stage): string {
  if (stage === "accept") return p.form1_notes ?? "";
  if (stage === "finish") {
    return [p.completion_status === "completed" ? "סיים/ה" : p.completion_status === "dropped" ? "נשר/ה" : "", p.form2_notes].filter(Boolean).join(" · ");
  }
  return [followText(p), p.followup_outcomes?.length ? p.placement_where : ""].filter(Boolean).join(" · ");
}

/**
 * Acceptance, completion and follow-up of one activity, filled by all its guides together:
 * every field saves by itself, and you see who else is on a person.
 */
export function FollowupBoard({
  landingId,
  header,
  initial,
  files: initialFiles,
  initialStage,
  initialPerson,
}: {
  landingId: string;
  header: ProviderHeader;
  initial: FollowupState;
  files: FileRow[];
  initialStage: Stage;
  initialPerson: string | null;
}) {
  const { toast } = useToast();
  const [stored, setData] = useState(initial);
  // what was just pressed and is still on its way: shown at once, saved in order
  const [pressed, setPressed] = useState<Record<string, unknown>>({});
  const data = overlay(stored, pressed);
  const lanes = useRef(new Map<string, { chain: Promise<void>; confirmed: unknown; waiting: number; failed: boolean }>());
  const [signedOut, setSignedOut] = useState(false);
  const [stage, setStage] = useState<Stage>(initialStage);
  const [open, setOpen] = useState<string | null>(initialPerson);
  const interview = useInterview(landingId);
  const [picked, setPicked] = useState<string[]>([]);
  const [files, setFiles] = useState(initialFiles);
  const base = `/api/landings/${encodeURIComponent(landingId)}/followup`;
  // a refresh that was sent before a save must not bring the old value back
  const writes = useRef(0);
  const target = open ?? stage;

  const refresh = useCallback(async () => {
    const before = writes.current;
    try {
      const res = await fetch(base, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ target }) });
      const j = await res.json();
      if (res.status === 401) setSignedOut(true);
      if (res.ok && j.success) setSignedOut(false);
      if (res.ok && j.success && before === writes.current) setData(j);
    } catch {
      // offline for a moment: the next round catches up
    }
  }, [base, target]);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 5000);
    return () => clearInterval(timer);
  }, [refresh]);

  const patch = useCallback(
    async (id: string, field: ParticipantField | ActivityField | `answer:${string}`, value: unknown, from: unknown, force?: boolean) => {
      writes.current += 1;
      try {
        const res = await fetch(base, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ target: id, field, value, base: from, force }),
          keepalive: true,
        });
        const j = await res.json().catch(() => ({}));
        // and neither does one sent while the save was on its way
        writes.current += 1;
        if (res.status === 409) return { ok: false, conflict: true, current: j.current };
        if (res.status === 401) {
          setSignedOut(true);
          return { ok: false };
        }
        if (!res.ok || !j.success) {
          toast(j.error || "השמירה נכשלה", "error");
          return { ok: false };
        }
        setData((d) =>
          id === "activity"
            ? { ...d, activity: { ...d.activity, [field]: j.value } }
            : {
                ...d,
                people: d.people.map((p) =>
                  p.id !== id ? p : field.startsWith("answer:") ? { ...p, answers: { ...p.answers, [field.slice(7)]: j.value } } : { ...p, [field]: j.value }
                ),
              }
        );
        return { ok: true, value: j.value };
      } catch {
        toast("אין חיבור. השינוי לא נשמר", "error");
        return { ok: false };
      }
    },
    [base, toast]
  );

  /**
   * A button press. Presses on the same field go out one after the other, each knowing what
   * the one before it saved, so quick presses are neither lost nor taken for someone else's.
   */
  const press = (id: string, field: ParticipantField | ActivityField | `answer:${string}`, value: unknown) => {
    const key = `${id}|${field}`;
    const lane = lanes.current.get(key) ?? { chain: Promise.resolve(), confirmed: fieldValue(stored, id, field), waiting: 0, failed: false };
    lanes.current.set(key, lane);
    lane.waiting += 1;
    setPressed((cur) => ({ ...cur, [key]: value }));
    lane.chain = lane.chain.then(async () => {
      if (!lane.failed) {
        const r = await patch(id, field, value, lane.confirmed);
        if (r.ok) lane.confirmed = r.value;
        else {
          lane.failed = true;
          if (r.conflict) {
            toast("מדריך אחר עדכן בינתיים. מוצג מה שנשמר אצלו", "error");
            writes.current += 1;
            await refresh();
          }
        }
      }
      lane.waiting -= 1;
      if (lane.waiting > 0) return;
      lanes.current.delete(key);
      setPressed((cur) => {
        const next = { ...cur };
        delete next[key];
        return next;
      });
    });
    return lane.chain;
  };

  const choose = (p: Participant | null, field: ParticipantField | ActivityField, value: unknown) => press(p?.id ?? "activity", field, value);
  const chooseAnswer = (p: Participant, questionId: string, value: string) => press(p.id, `answer:${questionId}`, value);

  /** Add or remove one of the guides' own questions, then show the fresh list. */
  const editQuestions = async (url: string, init: RequestInit) => {
    try {
      const res = await fetch(url, init);
      const j = await res.json().catch(() => ({}));
      if (!res.ok || !j.success) {
        toast(j.error || "השמירה נכשלה", "error");
        return false;
      }
      writes.current += 1;
      await refresh();
      return true;
    } catch {
      toast("אין חיבור. השינוי לא נשמר", "error");
      return false;
    }
  };

  const addQuestion = (p: Participant) => (question: { label: string; type: QuestionType; options: string[] }, forEveryone: boolean) =>
    editQuestions(`${base}/questions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stage, question, registrationId: forEveryone ? null : p.id }),
    });

  const removeQuestion = (q: StageQuestion) => {
    if (!confirm(q.only ? `להסיר את השאלה "${q.label}"?` : `להסיר את השאלה "${q.label}" מכל המשתתפים? התשובות שנכתבו לא יוצגו יותר.`)) return;
    void editQuestions(`${base}/questions?questionId=${encodeURIComponent(q.id)}`, { method: "DELETE" });
  };

  const textSave =
    (id: string, field: ParticipantField | ActivityField): Save =>
    (value, from, force) =>
      patch(id, field, value, from ?? null, force);

  const here = (key: string) => data.present.filter((p) => p.target === key).map((p) => p.name);
  const people = data.people.filter((p) => inStage(p, stage));
  const person = open ? data.people.find((p) => p.id === open) : undefined;

  const address = (nextStage: Stage, reg: string | null) => `${window.location.pathname}?tab=${nextStage}${reg ? `&reg=${reg}` : ""}`;
  const pushed = useRef(false);
  const go = (next: string | null) => {
    setOpen(next);
    window.scrollTo({ top: 0 });
    if (next) {
      window.history.pushState(null, "", address(stage, next));
      pushed.current = true;
    } else if (pushed.current) {
      pushed.current = false;
      window.history.back();
    } else window.history.replaceState(null, "", address(stage, null));
  };

  useEffect(() => {
    const onPop = () => {
      const q = new URLSearchParams(window.location.search);
      const tabName = q.get("tab") as Stage | null;
      if (tabName && STAGES.includes(tabName)) setStage(tabName);
      setOpen(q.get("reg"));
      pushed.current = false;
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const upload = async (regId: string, file: File) => {
    const fd = new FormData();
    try {
      fd.append("file", await shrinkForUpload(file));
      const res = await fetch(`/api/landings/${encodeURIComponent(landingId)}/registrations/${regId}/attachments`, { method: "POST", body: fd });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error);
      setFiles((cur) => [...cur, { id: j.id ?? `${Date.now()}`, registration_id: regId, file_name: file.name }]);
      toast("הקובץ הועלה", "success");
    } catch (e) {
      toast(hebrewError(e instanceof Error ? e.message : "", "שגיאה בהעלאה"), "error");
    }
  };

  const providerBox = (
    <div className="rounded-2xl border p-3 text-sm space-y-0.5" style={{ borderColor: "#B9DCE6", background: "#E6F3F7", color: "#12333F" }}>
      <div className="font-bold">{header.title}{header.areas ? ` · ${header.areas}` : ""}</div>
      <div>{[header.provider && `ספק: ${header.provider}`, header.contact && `איש קשר: ${header.contact}`].filter(Boolean).join(" · ")}</div>
      <div>
        {header.phone && <a className="underline" href={`tel:${header.phone}`}><bdi>{header.phone}</bdi></a>}
        {header.phone && header.email ? " · " : ""}
        {header.email && <bdi>{header.email}</bdi>}
      </div>
    </div>
  );

  const yesNo = (p: Participant, compact = false) => {
    const accept = stage === "accept";
    const field: ParticipantField = accept ? "acceptance_status" : "completion_status";
    const value = accept ? p.acceptance_status : p.completion_status;
    const [yes, no] = accept ? (["accepted", "rejected"] as const) : (["completed", "dropped"] as const);
    const labels = accept ? ["התקבל/ה", "לא התקבל/ה"] : ["סיים/ה", "נשר/ה"];
    return (
      <div className={compact ? "flex gap-2" : "grid grid-cols-2 gap-2"}>
        <Choice tone="yes" on={value === yes} aria-label={`${labels[0]}: ${p.full_name}`} onClick={() => void choose(p, field, value === yes ? null : yes)}>
          {compact ? "✓" : `✓ ${labels[0]}`}
        </Choice>
        <Choice tone="no" on={value === no} aria-label={`${labels[1]}: ${p.full_name}`} onClick={() => void choose(p, field, value === no ? null : no)}>
          {compact ? "✗" : `✗ ${labels[1]}`}
        </Choice>
      </div>
    );
  };

  const signIn = signedOut && (
    <div role="alert" className="rounded-lg border p-3 text-sm space-y-2" style={{ borderColor: "#E0B100", background: "#FFF6D6", color: "#5A4500" }}>
      <p className="font-semibold">התנתקתם מהחשבון, ולכן השינויים לא נשמרים.</p>
      <p>התחברו בחלון חדש וחזרו לכאן. מה שכתבתם מחכה.</p>
      <a className="av-btn av-btn-primary" href="/auth/login?redirect=%2Fdashboard%2Fmy" target="_blank" rel="noreferrer">להתחבר</a>
    </div>
  );

  if (person) {
    const others = here(person.id);
    const mine = files.filter((f) => f.registration_id === person.id);
    const chosen = person.followup_outcomes ?? [];
    return (
      <div className="space-y-4">
        {signIn}
        <div className="flex items-center justify-between gap-3">
          <button type="button" className="av-btn av-btn-ghost" onClick={() => go(null)}>→ לרשימה</button>
          <Chip bg="#EEE6CF" color="#5A4E33">{STAGE_LABEL[stage]}</Chip>
        </div>
        <div>
          <h2 className="text-xl font-bold" style={strong}>{person.full_name}</h2>
          <p className="text-sm" style={muted}>
            {person.phone && <a className="underline" href={`tel:${person.phone}`}><bdi>{person.phone}</bdi></a>}{" "}
            · <Link className="underline" href={`/dashboard/my/${landingId}/registrants/${person.id}`}>כל הפרטים מכל השלבים</Link>
          </p>
          {others.length > 0 && <p role="status" className="mt-2 text-sm font-semibold" style={{ color: "#8A3FA0" }}>● {others.join(", ")} נמצא/ת עכשיו בכרטיס הזה</p>}
        </div>

        {stage === "accept" && <InterviewPerson key={person.id} landingId={landingId} registrationId={person.id} interview={interview} />}

        <div key={`${stage}-${person.id}`} className="rounded-2xl border p-4 space-y-4" style={panel}>
          {stage === "follow" ? (
            <>
              <div className="font-bold" style={strong}>מה קורה עם {person.full_name} היום?</div>
              <div className="grid gap-2">
                {OUTCOMES.map((o) => (
                  <Choice key={o} on={chosen.includes(o)} onClick={() => void choose(person, "followup_outcomes", chosen.includes(o) ? chosen.filter((x) => x !== o) : [...chosen, o])}>
                    {chosen.includes(o) ? `✓ ${o}` : o}
                  </Choice>
                ))}
              </div>
              <TextField label="פירוט" value={person.placement_where ?? null} save={textSave(person.id, "placement_where")} />
            </>
          ) : (
            <>
              {yesNo(person)}
              <TextField
                label="הערה"
                value={(stage === "accept" ? person.form1_notes : person.form2_notes) ?? null}
                save={textSave(person.id, stage === "accept" ? "form1_notes" : "form2_notes")}
              />
            </>
          )}
          {stage !== "accept" && (
            <StageQuestions
              person={person}
              questions={questionsFor(data.questions, stage, person.id)}
              save={(qid) => (value, from, force) => patch(person.id, `answer:${qid}`, value, from, force)}
              choose={(qid, value) => void chooseAnswer(person, qid, value)}
              add={addQuestion(person)}
              remove={removeQuestion}
            />
          )}
          {stage === "accept" && (
            <div className="space-y-1">
              {mine.map((f) => <div key={f.id} className="text-sm" style={muted}>📎 {f.file_name}</div>)}
              <label className="av-btn av-btn-ghost cursor-pointer">
                צירוף קובץ
                <input
                  type="file"
                  accept=".pdf,image/jpeg,image/png"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void upload(person.id, f);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
          )}
          {person.updatedBy && <p className="text-xs" style={muted}>עדכון אחרון: {person.updatedBy}</p>}
        </div>
        <NotesGuidance />
      </div>
    );
  }

  const shown = stageOrder(people, stage);
  const stageChip = (p: Participant) => {
    if (stage === "accept") {
      if (p.acceptance_status === "accepted") return <Chip bg="#DCEFD9" color="#1F5129">התקבל/ה</Chip>;
      return p.acceptance_status === "rejected" ? <Chip bg="#F4D3C8" color="#7A2410">לא התקבל/ה</Chip> : <Chip bg="#F6D58A" color="#4A3500">מחכה להחלטה</Chip>;
    }
    if (stage === "finish") {
      if (p.completion_status === "completed") return <Chip bg="#DCEFD9" color="#1F5129">סיים/ה</Chip>;
      return p.completion_status === "dropped" ? <Chip bg="#F4D3C8" color="#7A2410">נשר/ה</Chip> : <Chip bg="#F6D58A" color="#4A3500">עוד לא מולא</Chip>;
    }
    if (!isFilled(p, stage)) return <Chip bg="#F6D58A" color="#4A3500">עוד לא מולא</Chip>;
    return <Chip bg="#DCEFD9" color="#1F5129">{followText(p)}</Chip>;
  };
  const sharedQuestions = (questionStage: "finish" | "follow") =>
    data.questions
      .filter((q) => q.stage === questionStage && q.only === null)
      .map(({ id, label, type, options, required }) => ({ id, label, type, options, required }));
  const saveShared = (questionStage: "finish" | "follow") => (questions: unknown, known: string[]) =>
    editQuestions(`${base}/questions`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stage: questionStage, questions, known }),
    });
  const filled = people.filter((p) => isFilled(p, stage)).length;
  const selected = picked.filter((id) => shown.some((p) => p.id === id));

  const bulk = async (value: "accepted" | "rejected") => {
    for (const p of shown.filter((x) => selected.includes(x.id))) await choose(p, "acceptance_status", value);
    setPicked([]);
  };

  const segment = <T extends string>(options: { key: T; label: string }[], current: T, set: (k: T) => void) => (
    <div className="flex gap-1 rounded-xl p-1" style={{ background: "var(--brand-accent-soft)" }}>
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          aria-pressed={current === o.key}
          onClick={() => set(o.key)}
          className="min-h-11 flex-1 rounded-lg px-1 text-sm font-bold"
          style={current === o.key ? { background: "#fff", color: "#2B2418" } : strong}
        >
          {o.label}
        </button>
      ))}
    </div>
  );

  return (
    <div className="space-y-4">
      {!data.ready && (
        <p role="alert" className="text-sm rounded-lg border p-3" style={{ borderColor: "#E0B100", background: "#FFF6D6", color: "#5A4500" }}>
          המעקב עוד לא הופעל בבסיס הנתונים. פנו למנהל המערכת.
        </p>
      )}
      {signIn}
      {providerBox}
      {segment(STAGES.map((s) => ({ key: s, label: s === "accept" ? "ראיון וקבלה" : STAGE_LABEL[s] })), stage, (s) => {
        setStage(s);
        if (s === "accept") void interview.load();
        setPicked([]);
        window.history.replaceState(null, "", address(s, null));
      })}
      {stage === "accept" ? (
        <InterviewSetup landingId={landingId} interview={interview} open={go} />
      ) : (
        <SharedQuestions
          key={stage}
          title={stage === "finish" ? "שאלות לסיום" : "שאלות להשמה / מעקב"}
          hint="שאלות שמופיעות בכרטיס של כל משתתף."
          saved={sharedQuestions(stage)}
          onSave={saveShared(stage)}
        />
      )}
      <h3 className="font-bold" style={strong}>משתתפים ({shown.length})</h3>
      <p className="text-sm" style={muted}>{filled} מתוך {people.length} מולאו</p>
      {data.people.length === 0 && <p className="text-sm" style={muted}>אין נרשמים עדיין.</p>}
      {shown.map((p) => {
        const others = here(p.id);
        return (
          <div key={p.id} className="rounded-2xl border p-3 flex flex-wrap items-center gap-3" style={{ ...panel, ...(others.length ? { borderColor: "#8A3FA0", borderWidth: 2 } : {}) }}>
            {stage === "accept" && (
              <input
                type="checkbox"
                className="h-5 w-5"
                aria-label={`בחירת ${p.full_name}`}
                checked={picked.includes(p.id)}
                onChange={(e) => setPicked((cur) => (e.target.checked ? [...cur, p.id] : cur.filter((x) => x !== p.id)))}
              />
            )}
            {/* the name keeps its width; on a phone the buttons move below it */}
            <div className="min-w-40 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <div className="font-bold" style={strong}>{p.full_name}</div>
                {stageChip(p)}
              </div>
              <div className="truncate text-sm" style={muted}>
                {others.length ? `● ${others.join(", ")} כאן עכשיו` : [stage === "accept" ? interview.timeText(p.id) : "", summary(p, stage)].filter(Boolean).join(" · ")}
              </div>
            </div>
            <div className="flex gap-2">
              {stage === "accept" && yesNo(p, true)}
              <button type="button" className="av-btn av-btn-ghost" onClick={() => go(p.id)}>לפתוח</button>
            </div>
          </div>
        );
      })}

      {stage === "accept" && selected.length > 0 && (
        <div className="rounded-2xl border p-3 flex flex-wrap items-center justify-between gap-3" style={panel}>
          <b style={strong}>נבחרו {selected.length}</b>
          <div className="flex gap-2">
            <Choice tone="yes" on onClick={() => void bulk("accepted")}>✓ לקבל</Choice>
            <Choice tone="no" on={false} onClick={() => void bulk("rejected")}>✗ לא</Choice>
          </div>
        </div>
      )}

      {stage === "finish" && (
        <div className="space-y-3">
          <h3 className="font-bold" style={strong}>על המענה כולו</h3>
          <div className="rounded-2xl border p-4 space-y-4" style={panel}>
            {(
              [
                ["professionalism_rating", "עד כמה הספק היה מקצועי?"],
                ["audience_fit_rating", "עד כמה התאים לקהל היעד?"],
              ] as const
            ).map(([field, label]) => (
              <div key={field} className="space-y-1" role="group" aria-label={label}>
                <div className="text-sm font-semibold" style={strong}>{label}</div>
                <div className="grid grid-cols-5 gap-2">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Choice key={n} on={data.activity[field] === n} onClick={() => void choose(null, field, data.activity[field] === n ? null : n)}>{n}</Choice>
                  ))}
                </div>
              </div>
            ))}
            <TextField label="מה עבד ומה פחות" value={data.activity.form2_notes} save={textSave("activity", "form2_notes")} />
          </div>
          <Suppliers value={data.activity.suppliers} save={textSave("activity", "suppliers")} />
        </div>
      )}
    </div>
  );
}

/** The stored value of one field, as the server knows it. */
function fieldValue(state: FollowupState, id: string, field: string): unknown {
  if (id === "activity") return (state.activity as unknown as Record<string, unknown>)[field] ?? null;
  const p = state.people.find((x) => x.id === id);
  if (field.startsWith("answer:")) return p?.answers?.[field.slice(7)] ?? "";
  return (p as unknown as Record<string, unknown> | undefined)?.[field] ?? null;
}

/** The stored state with the presses that are still being saved on top. */
function overlay(state: FollowupState, pressed: Record<string, unknown>): FollowupState {
  const keys = Object.keys(pressed);
  if (keys.length === 0) return state;
  let { activity, people } = state;
  for (const key of keys) {
    const [id, field] = key.split("|");
    const value = pressed[key];
    if (id === "activity") activity = { ...activity, [field]: value };
    else {
      people = people.map((p) =>
        p.id !== id ? p : field.startsWith("answer:") ? { ...p, answers: { ...p.answers, [field.slice(7)]: value as string } } : { ...p, [field]: value }
      );
    }
  }
  return { ...state, activity, people };
}
