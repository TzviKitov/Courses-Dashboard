"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Switch } from "@/components/ui/Switch";
import { useToast } from "@/components/ui/Toast";
import {
  SLOT_LENGTHS,
  formatSlot,
  generateSlots,
  type InterviewConfig,
  type InterviewWindow,
} from "@/lib/landings/interview-time";

interface SlotView {
  id: string;
  startsAt: string;
  endsAt: string;
  booked: boolean;
  who: { name: string; phone: string } | null;
}

interface State {
  enabled: boolean;
  config: InterviewConfig;
  slots: SlotView[];
  tableReady: boolean;
}

const EMPTY_WINDOW: InterviewWindow = { date: "", from: "16:00", to: "19:00" };

function timeOf(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jerusalem", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
}
function dayOf(iso: string): string {
  return new Intl.DateTimeFormat("he-IL", { timeZone: "Asia/Jerusalem", weekday: "long", day: "numeric", month: "numeric" }).format(new Date(iso));
}

/**
 * The guide's interview calendar: one switch, the days and hours that are open, the length of an
 * interview, and an overview of who took which time (a time can be freed with one tap).
 */
export function InterviewCalendarEditor({ landingId }: { landingId: string }) {
  const { toast } = useToast();
  const [state, setState] = useState<State | null>(null);
  const [windows, setWindows] = useState<InterviewWindow[]>([]);
  const [slotMinutes, setSlotMinutes] = useState(20);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    fetch(`/api/landings/${encodeURIComponent(landingId)}/interview`, { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        if (!j.success) throw new Error(j.error || "לא ניתן לטעון");
        setState({ enabled: j.enabled, config: j.config, slots: j.slots, tableReady: j.tableReady });
        setWindows(j.config.windows.length ? j.config.windows : [{ ...EMPTY_WINDOW }]);
        setSlotMinutes(j.config.slotMinutes);
      })
      .catch((e) => toast(e instanceof Error ? e.message : "לא ניתן לטעון", "error"));
  }, [landingId, toast]);
  useEffect(load, [load]);

  const save = async (enabled: boolean) => {
    setSaving(true);
    try {
      const res = await fetch(`/api/landings/${encodeURIComponent(landingId)}/interview`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled, config: { slotMinutes, windows: windows.filter((w) => w.date) } }),
      });
      const j = await res.json();
      if (!res.ok || !j.success) throw new Error(j.error || "השמירה נכשלה");
      toast(enabled ? "יומן הראיונות נשמר" : "הראיונות כובו", "success");
      load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "השמירה נכשלה", "error");
    } finally {
      setSaving(false);
    }
  };

  const release = async (slot: SlotView) => {
    if (!confirm(`לשחרר את ${formatSlot(slot.startsAt)}${slot.who ? ` (${slot.who.name})` : ""}? המועד יהיה פנוי להרשמה.`)) return;
    const res = await fetch(`/api/landings/${encodeURIComponent(landingId)}/interview/release`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slotId: slot.id }),
    });
    if (res.ok) {
      toast("המועד שוחרר", "success");
      load();
    } else toast("השחרור נכשל", "error");
  };

  const preview = useMemo(
    () => generateSlots({ slotMinutes, windows: windows.filter((w) => w.date && w.to > w.from) }).length,
    [windows, slotMinutes]
  );

  const byDay = useMemo(() => {
    const map = new Map<string, SlotView[]>();
    for (const s of state?.slots ?? []) map.set(dayOf(s.startsAt), [...(map.get(dayOf(s.startsAt)) ?? []), s]);
    return [...map.entries()];
  }, [state]);

  if (!state) return <p className="text-sm" style={{ color: "var(--brand-text-muted)" }}>טוען…</p>;

  const setWin = (i: number, patch: Partial<InterviewWindow>) =>
    setWindows((cur) => cur.map((w, k) => (k === i ? { ...w, ...patch } : w)));
  const box = "h-11 px-3 rounded-lg border bg-white text-sm";
  const border = { borderColor: "var(--brand-border)" };
  const booked = state.slots.filter((s) => s.booked).length;

  return (
    <div className="space-y-6">
      {!state.tableReady && (
        <p role="alert" className="text-sm rounded-lg border p-3" style={{ borderColor: "#E0B100", background: "#FFF6D6", color: "#5A4500" }}>
          יומן הראיונות עוד לא הופעל בבסיס הנתונים. פנו למנהל המערכת.
        </p>
      )}

      <section className="rounded-2xl border p-4 flex items-start justify-between gap-4" style={{ background: "var(--brand-surface)", ...border }}>
        <div>
          <h2 className="font-bold" style={{ color: "var(--brand-text)" }}>ראיונות קבלה</h2>
          <p className="text-sm" style={{ color: "var(--brand-text-muted)" }}>
            כשזה דלוק, מי שנרשם בוחר מועד פנוי ביומן. כשזה כבוי, אין שאלת ראיון בטופס.
          </p>
        </div>
        <Switch label="ראיונות קבלה" checked={state.enabled} disabled={saving} onChange={(v) => void save(v)} />
      </section>

      {state.enabled && (
        <>
          <section className="rounded-2xl border p-4 space-y-4" style={{ background: "var(--brand-surface)", ...border }}>
            <h2 className="font-bold" style={{ color: "var(--brand-text)" }}>ימים ושעות פתוחים</h2>
            <div className="space-y-2">
              {windows.map((w, i) => (
                <div key={i} className="flex flex-wrap items-center gap-2">
                  <input type="date" dir="ltr" value={w.date} onChange={(e) => setWin(i, { date: e.target.value })} className={box} style={border} aria-label="תאריך" />
                  <span className="text-sm" style={{ color: "var(--brand-text-muted)" }}>משעה</span>
                  <input type="time" dir="ltr" value={w.from} onChange={(e) => setWin(i, { from: e.target.value })} className={box} style={border} aria-label="משעה" />
                  <span className="text-sm" style={{ color: "var(--brand-text-muted)" }}>עד</span>
                  <input type="time" dir="ltr" value={w.to} onChange={(e) => setWin(i, { to: e.target.value })} className={box} style={border} aria-label="עד שעה" />
                  <button
                    type="button"
                    onClick={() => setWindows((cur) => (cur.length > 1 ? cur.filter((_, k) => k !== i) : [{ ...EMPTY_WINDOW }]))}
                    aria-label="הסרת יום"
                    className="h-11 w-11 rounded-lg border"
                    style={border}
                  >
                    <span className="material-symbols-rounded" aria-hidden style={{ fontSize: 20 }}>close</span>
                  </button>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className="av-btn av-btn-secondary" onClick={() => setWindows((cur) => [...cur, { ...EMPTY_WINDOW, date: cur[cur.length - 1]?.date ?? "" }])}>
                הוספת יום
              </button>
              <label className="flex items-center gap-2 text-sm" style={{ color: "var(--brand-text)" }}>
                אורך ראיון
                <select value={slotMinutes} onChange={(e) => setSlotMinutes(Number(e.target.value))} className={box} style={border}>
                  {SLOT_LENGTHS.map((m) => (
                    <option key={m} value={m}>{m} דקות</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" disabled={saving} onClick={() => void save(true)} className="av-btn av-btn-primary">
                {saving ? "שומר…" : "שמירה ויצירת המועדים"}
              </button>
              <span className="text-sm" style={{ color: "var(--brand-text-muted)" }}>
                {preview > 0 ? `ייווצרו ${preview} מועדים` : "הוסיפו יום ושעות"}
              </span>
            </div>
            <p className="text-xs" style={{ color: "var(--brand-text-muted)" }}>
              מועדים שכבר נתפסו לא נמחקים, גם אם מסירים את היום.
            </p>
          </section>

          <section className="rounded-2xl border p-4 space-y-4" style={{ background: "var(--brand-surface)", ...border }}>
            <h2 className="font-bold" style={{ color: "var(--brand-text)" }}>
              היומן {state.slots.length > 0 ? `(${booked} תפוסים מתוך ${state.slots.length})` : ""}
            </h2>
            {byDay.length === 0 ? (
              <p className="text-sm" style={{ color: "var(--brand-text-muted)" }}>עוד אין מועדים. שמרו ימים ושעות למעלה.</p>
            ) : (
              byDay.map(([day, list]) => (
                <div key={day}>
                  <div className="text-sm font-semibold mb-2" style={{ color: "var(--brand-text)" }}>{day}</div>
                  <div className="flex flex-wrap gap-2">
                    {list.map((s) =>
                      s.booked ? (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => void release(s)}
                          title="לחיצה משחררת את המועד"
                          className="px-3 h-11 rounded-lg text-sm text-white"
                          style={{ background: "var(--color-success, #2E6B3A)" }}
                        >
                          <bdi>{timeOf(s.startsAt)}</bdi>
                          {s.who ? ` · ${s.who.name}` : ""}
                        </button>
                      ) : (
                        <span key={s.id} className="px-3 h-11 inline-flex items-center rounded-lg border text-sm tabular-nums" style={border}>
                          <bdi>{timeOf(s.startsAt)}</bdi>
                        </span>
                      )
                    )}
                  </div>
                </div>
              ))
            )}
          </section>
        </>
      )}
    </div>
  );
}
