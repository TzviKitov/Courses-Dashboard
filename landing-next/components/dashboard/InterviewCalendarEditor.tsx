"use client";

import { useCallback, useEffect, useState } from "react";
import { Switch } from "@/components/ui/Switch";
import { useToast } from "@/components/ui/Toast";
import type { InterviewConfig, InterviewWindow } from "@/lib/landings/interview-time";
import { EMPTY_WINDOW, InterviewTimes } from "@/components/dashboard/InterviewTimes";

interface State {
  enabled: boolean;
  config: InterviewConfig;
  tableReady: boolean;
}

/**
 * The guide's interview calendar: one switch, the days and hours that are open, the length of an
 * interview, and an overview of who took which time (a time can be freed with one tap).
 */
export function InterviewCalendarEditor({ landingId, onSaved }: { landingId: string; onSaved?: () => void }) {
  const { toast } = useToast();
  const [state, setState] = useState<State | null>(null);
  const [windows, setWindows] = useState<InterviewWindow[]>([]);
  const [slotMinutes, setSlotMinutes] = useState(20);
  const [saving, setSaving] = useState(false);
  // once there are times, the list of participants matters more than the hours
  const [editTimes, setEditTimes] = useState(false);

  const load = useCallback(() => {
    fetch(`/api/landings/${encodeURIComponent(landingId)}/interview`, { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        if (!j.success) throw new Error(j.error || "לא ניתן לטעון");
        setState({ enabled: j.enabled, config: j.config, tableReady: j.tableReady });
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
      setEditTimes(false);
      load();
      onSaved?.();
    } catch (e) {
      toast(e instanceof Error ? e.message : "השמירה נכשלה", "error");
    } finally {
      setSaving(false);
    }
  };

  if (!state) return <p className="text-sm" style={{ color: "var(--brand-text-muted)" }}>טוען…</p>;

  const border = { borderColor: "var(--brand-border)" };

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

      {state.enabled && state.config.windows.length > 0 && !editTimes && (
        <button type="button" className="av-btn av-btn-ghost w-full" onClick={() => setEditTimes(true)}>
          ימים ושעות לראיונות: עריכה
        </button>
      )}
      {state.enabled && (state.config.windows.length === 0 || editTimes) && (
        <>
          <section className="rounded-2xl border p-4 space-y-4" style={{ background: "var(--brand-surface)", ...border }}>
            <h2 className="font-bold" style={{ color: "var(--brand-text)" }}>ימים ושעות פתוחים</h2>
            <InterviewTimes
              value={{ slotMinutes, windows }}
              onChange={(next) => {
                setWindows(next.windows);
                setSlotMinutes(next.slotMinutes);
              }}
            />
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" disabled={saving} onClick={() => void save(true)} className="av-btn av-btn-primary">
                {saving ? "שומר…" : "שמירה ויצירת המועדים"}
              </button>
            </div>
            <p className="text-xs" style={{ color: "var(--brand-text-muted)" }}>
              מועדים שכבר נתפסו לא נמחקים, גם אם מסירים את היום.
            </p>
          </section>
        </>
      )}
    </div>
  );
}
