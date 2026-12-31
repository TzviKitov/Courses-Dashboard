/**
 * Pure interview-calendar logic (no server imports, so the browser can use it too):
 * cleaning the guide's days and hours, Israel time, cutting windows into slots, and the label.
 */

export interface InterviewWindow {
  /** YYYY-MM-DD, Israel date */
  date: string;
  /** HH:MM, Israel time */
  from: string;
  to: string;
}

export interface InterviewConfig {
  slotMinutes: number;
  windows: InterviewWindow[];
}

export const SLOT_LENGTHS = [10, 15, 20, 30, 45, 60];
export const MAX_WINDOWS = 40;
export const MAX_SLOTS = 400;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Clean what came from the browser: only valid days and hours, sorted, no duplicates. */
export function cleanInterviewConfig(raw: unknown): InterviewConfig {
  const r = (raw ?? {}) as { slotMinutes?: unknown; windows?: unknown };
  const slotMinutes = SLOT_LENGTHS.includes(Number(r.slotMinutes)) ? Number(r.slotMinutes) : 20;
  const seen = new Set<string>();
  const windows: InterviewWindow[] = [];
  for (const w of Array.isArray(r.windows) ? r.windows : []) {
    const x = w as Partial<InterviewWindow>;
    if (typeof x.date !== "string" || !DATE_RE.test(x.date)) continue;
    if (typeof x.from !== "string" || !TIME_RE.test(x.from)) continue;
    if (typeof x.to !== "string" || !TIME_RE.test(x.to)) continue;
    if (x.to <= x.from) continue;
    const key = `${x.date} ${x.from} ${x.to}`;
    if (seen.has(key)) continue;
    seen.add(key);
    windows.push({ date: x.date, from: x.from, to: x.to });
    if (windows.length >= MAX_WINDOWS) break;
  }
  windows.sort((a, b) => (a.date + a.from).localeCompare(b.date + b.from));
  return { slotMinutes, windows };
}

/** Offset of Asia/Jerusalem from UTC, in minutes, at the given instant. */
function israelOffsetMinutes(at: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jerusalem",
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
  return Math.round((asUtc - Math.floor(at.getTime() / 60000) * 60000) / 60000);
}

/** "2027-01-05" + "16:20" in Israel time -> the exact instant (summer and winter time handled). */
export function israelToDate(date: string, time: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  const [h, mi] = time.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi);
  let result = guess - israelOffsetMinutes(new Date(guess)) * 60000;
  // the offset can differ right at a clock change: check once more at the result
  result = guess - israelOffsetMinutes(new Date(result)) * 60000;
  return new Date(result);
}

export interface SlotTime {
  startsAt: string; // ISO
  endsAt: string;
}

/** Cut every window into slots of `slotMinutes`; a slot must end by the window's end. */
export function generateSlots(config: InterviewConfig): SlotTime[] {
  const out: SlotTime[] = [];
  for (const w of config.windows) {
    const start = israelToDate(w.date, w.from).getTime();
    const end = israelToDate(w.date, w.to).getTime();
    for (let t = start; t + config.slotMinutes * 60000 <= end; t += config.slotMinutes * 60000) {
      out.push({ startsAt: new Date(t).toISOString(), endsAt: new Date(t + config.slotMinutes * 60000).toISOString() });
      if (out.length >= MAX_SLOTS) return out;
    }
  }
  return out;
}

/** "יום ג׳ 5.1.2027, 16:20" in Israel time. */
export function formatSlot(startsAt: string, lang: "he" | "ar" = "he"): string {
  const d = new Date(startsAt);
  const locale = lang === "ar" ? "ar-IL-u-nu-latn" : "he-IL";
  const day = new Intl.DateTimeFormat(locale, { timeZone: "Asia/Jerusalem", weekday: "long" }).format(d);
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jerusalem", day: "numeric", month: "numeric", year: "numeric" }).formatToParts(d);
  const part = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const date = `${part("day")}.${part("month")}.${part("year")}`;
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jerusalem", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
  return `${day} ${date}, ${time}`;
}
