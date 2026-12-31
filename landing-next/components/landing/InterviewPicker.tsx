"use client";

import { useEffect, useMemo, useState } from "react";
import { useT } from "@/lib/i18n/provider";
import { formatSlot } from "@/lib/landings/interview-time";

interface Slot {
  id: string;
  startsAt: string;
  free: boolean;
}

interface Props {
  landingId: string;
  value: string;
  onChange: (slotId: string) => void;
  /** Tells the form whether there is a calendar at all (no slots = nothing to pick, nothing required). */
  onSlotCount: (count: number) => void;
  invalid?: boolean;
  /** "No time suits me" */
  unavailable: boolean;
  onUnavailableChange: (next: boolean) => void;
  note: string;
  onNoteChange: (next: string) => void;
}

function israelDay(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date(iso)); // YYYY-MM-DD
}

function israelTime(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jerusalem", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
}

/**
 * Interview calendar for the registration form: choose a day, then a free time. Taken times are
 * shown crossed out and cannot be chosen.
 */
export function InterviewPicker({ landingId, value, onChange, onSlotCount, invalid, unavailable, onUnavailableChange, note, onNoteChange }: Props) {
  const { t, lang } = useT();
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [day, setDay] = useState("");

  useEffect(() => {
    let live = true;
    fetch(`/api/landings/${encodeURIComponent(landingId)}/interview-slots`, { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        if (!live) return;
        const list: Slot[] = Array.isArray(j.slots) ? j.slots : [];
        setSlots(list);
        onSlotCount(list.filter((s) => s.free).length); // only free times make a choice required
        const firstFree = list.find((s) => s.free);
        if (firstFree) setDay(israelDay(firstFree.startsAt));
      })
      .catch(() => {
        if (live) {
          setSlots([]);
          onSlotCount(0);
        }
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [landingId]);

  const days = useMemo(() => {
    const map = new Map<string, Slot[]>();
    for (const s of slots ?? []) {
      const d = israelDay(s.startsAt);
      map.set(d, [...(map.get(d) ?? []), s]);
    }
    return [...map.entries()];
  }, [slots]);

  if (!slots || slots.length === 0) return null;

  const anyFree = slots.some((s) => s.free);
  const chosen = slots.find((s) => s.id === value);
  const todays = days.find(([d]) => d === day)?.[1] ?? [];
  const dayLabel = (iso: string) => {
    const f = new Intl.DateTimeFormat(lang === "ar" ? "ar-IL-u-nu-latn" : "he-IL", {
      timeZone: "Asia/Jerusalem",
      weekday: "short",
      day: "numeric",
      month: "numeric",
    });
    return f.format(new Date(iso));
  };

  return (
    <div
      className="rounded-xl border p-4 space-y-3"
      style={{ borderColor: invalid ? "var(--color-danger, #B3261E)" : "var(--color-border)" }}
      role="group"
      aria-label={t("reg.interviewPick")}
    >
      <div className="font-semibold text-sm">
        {t("reg.interviewPick")} <span className="text-red-500">*</span>
      </div>
      {!anyFree ? (
        <p className="text-sm" role="status">
          {t("reg.interviewFull")}
        </p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {days.map(([d, list]) => {
              const free = list.filter((s) => s.free).length;
              const on = d === day;
              return (
                <button
                  key={d}
                  type="button"
                  disabled={free === 0}
                  aria-pressed={on}
                  onClick={() => setDay(d)}
                  className="px-3 h-10 rounded-full border text-sm font-medium disabled:opacity-40"
                  style={{
                    borderColor: on ? "var(--color-primary)" : "var(--color-border)",
                    background: on ? "var(--color-primary)" : "transparent",
                    color: on ? "var(--color-on-primary, #fff)" : "inherit",
                  }}
                >
                  {dayLabel(list[0].startsAt)}
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {todays.map((s) => {
              const on = s.id === value;
              return (
                <button
                  key={s.id}
                  type="button"
                  disabled={!s.free}
                  aria-pressed={on}
                  onClick={() => {
                    onUnavailableChange(false);
                    onChange(s.id);
                  }}
                  className="h-11 rounded-lg border text-sm tabular-nums"
                  style={{
                    borderColor: on ? "var(--color-success, #2E6B3A)" : "var(--color-border)",
                    background: on ? "var(--color-success, #2E6B3A)" : "transparent",
                    color: on ? "#fff" : "inherit",
                    textDecoration: s.free ? "none" : "line-through",
                    opacity: s.free ? 1 : 0.4,
                    cursor: s.free ? "pointer" : "not-allowed",
                  }}
                >
                  <bdi>{israelTime(s.startsAt)}</bdi>
                </button>
              );
            })}
          </div>
          <p className="text-sm" role="status">
            {chosen
              ? t("reg.interviewChosen", { when: formatSlot(chosen.startsAt, lang === "ar" ? "ar" : "he") })
              : unavailable
                ? t("reg.interviewNoneText")
                : t("reg.interviewHint")}
          </p>
          <button
            type="button"
            aria-pressed={unavailable}
            onClick={() => {
              onUnavailableChange(!unavailable);
              if (!unavailable) onChange("");
            }}
            className="w-full min-h-11 rounded-lg border-2 text-sm font-semibold"
            style={{
              borderColor: unavailable ? "var(--color-primary)" : "var(--color-border)",
              background: unavailable ? "color-mix(in srgb, var(--color-primary) 12%, transparent)" : "transparent",
            }}
          >
            {unavailable ? "✓ " : ""}
            {t("reg.interviewNone")}
          </button>
          {unavailable && (
            <input
              type="text"
              value={note}
              maxLength={300}
              onChange={(e) => onNoteChange(e.target.value)}
              placeholder={t("reg.interviewNotePlaceholder")}
              aria-label={t("reg.interviewNotePlaceholder")}
              className="w-full h-11 px-3 rounded-lg border text-sm bg-[var(--color-surface)]"
              style={{ borderColor: "var(--color-border)" }}
            />
          )}
        </>
      )}
    </div>
  );
}
