"use client";

import {
  SLOT_LENGTHS,
  generateSlots,
  type InterviewConfig,
  type InterviewWindow,
} from "@/lib/landings/interview-time";

export const EMPTY_WINDOW: InterviewWindow = { date: "", from: "16:00", to: "19:00" };

const box = "h-11 px-3 rounded-lg border bg-white text-sm";
const border = { borderColor: "var(--brand-border)" };

/** The days and hours that are open for interviews, and how long each one takes. */
export function InterviewTimes({ value, onChange }: { value: InterviewConfig; onChange: (next: InterviewConfig) => void }) {
  const windows = value.windows.length ? value.windows : [EMPTY_WINDOW];
  const setWindows = (next: InterviewWindow[]) => onChange({ ...value, windows: next });
  const setWin = (i: number, patch: Partial<InterviewWindow>) => setWindows(windows.map((w, k) => (k === i ? { ...w, ...patch } : w)));
  const count = generateSlots({ slotMinutes: value.slotMinutes, windows: windows.filter((w) => w.date && w.to > w.from) }).length;

  return (
    <div className="space-y-3">
      {windows.map((w, i) => (
        <div key={i} className="flex flex-wrap items-center gap-2">
          <input type="date" dir="ltr" value={w.date} onChange={(e) => setWin(i, { date: e.target.value })} className={box} style={border} aria-label="תאריך" />
          <span className="text-sm" style={{ color: "var(--brand-text-muted)" }}>משעה</span>
          <input type="time" dir="ltr" value={w.from} onChange={(e) => setWin(i, { from: e.target.value })} className={box} style={border} aria-label="משעה" />
          <span className="text-sm" style={{ color: "var(--brand-text-muted)" }}>עד</span>
          <input type="time" dir="ltr" value={w.to} onChange={(e) => setWin(i, { to: e.target.value })} className={box} style={border} aria-label="עד שעה" />
          <button
            type="button"
            onClick={() => setWindows(windows.length > 1 ? windows.filter((_, k) => k !== i) : [{ ...EMPTY_WINDOW }])}
            aria-label="הסרת יום"
            className="h-11 w-11 rounded-lg border bg-white"
            style={border}
          >
            <span className="material-symbols-rounded" aria-hidden style={{ fontSize: 20 }}>close</span>
          </button>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="av-btn av-btn-ghost" onClick={() => setWindows([...windows, { ...EMPTY_WINDOW, date: windows[windows.length - 1]?.date ?? "" }])}>
          + יום נוסף
        </button>
        <label className="flex items-center gap-2 text-sm" style={{ color: "var(--brand-text)" }}>
          אורך כל ראיון
          <select value={value.slotMinutes} onChange={(e) => onChange({ slotMinutes: Number(e.target.value), windows })} className={box} style={border}>
            {SLOT_LENGTHS.map((m) => (
              <option key={m} value={m}>{m} דקות</option>
            ))}
          </select>
        </label>
        <span className="text-sm" style={{ color: "var(--brand-text-muted)" }}>{count > 0 ? `ייפתחו ${count} מועדים` : "בחרו יום ושעות"}</span>
      </div>
    </div>
  );
}
