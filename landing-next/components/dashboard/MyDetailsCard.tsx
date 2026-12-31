"use client";

import { useEffect, useState } from "react";
import { useToast } from "@/components/ui/Toast";

interface Details {
  displayName: string;
  phone: string;
  jobTitle: string;
  contactEmail: string;
}

const EMPTY: Details = { displayName: "", phone: "", jobTitle: "", contactEmail: "" };

/**
 * The guide's personal details, entered once here. Every new activity starts with them filled
 * in (name, job title, phone, contact email), so they are not typed again for each banner.
 */
export function MyDetailsCard() {
  const { toast } = useToast();
  const [d, setD] = useState<Details>(EMPTY);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let live = true;
    fetch("/api/me/details", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        if (!live || !j?.details) return;
        setD({ ...EMPTY, ...j.details });
        // Missing something: open it, so it gets filled in once.
        setOpen(!(j.details.displayName && j.details.jobTitle && j.details.phone));
      })
      .catch(() => {})
      .finally(() => live && setLoaded(true));
    return () => {
      live = false;
    };
  }, []);

  const save = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/me/details", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(d),
      });
      const j = await res.json();
      if (!res.ok || !j.success) throw new Error(j.error || "השמירה נכשלה");
      setD({ ...EMPTY, ...j.details });
      toast("הפרטים נשמרו. הם יתמלאו אוטומטית בכל מענה חדש", "success");
      setOpen(false);
    } catch (e) {
      toast(e instanceof Error ? e.message : "השמירה נכשלה", "error");
    } finally {
      setSaving(false);
    }
  };

  if (!loaded) return null;

  const field = (key: keyof Details, label: string, props: { type?: string; placeholder?: string; dir?: string } = {}) => (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-semibold" style={{ color: "var(--brand-text)" }}>
        {label}
      </span>
      <input
        value={d[key]}
        onChange={(e) => setD((cur) => ({ ...cur, [key]: e.target.value }))}
        type={props.type ?? "text"}
        dir={props.dir}
        placeholder={props.placeholder}
        className="h-11 px-3 rounded-lg border bg-white text-sm outline-none focus:ring-2"
        style={{ borderColor: "var(--brand-border)" }}
      />
    </label>
  );

  return (
    <section
      className="mb-6 rounded-2xl border"
      style={{ background: "var(--brand-surface)", borderColor: "var(--brand-border)" }}
      aria-labelledby="my-details"
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-3 p-4 text-start"
      >
        <span>
          <span id="my-details" className="block font-bold" style={{ color: "var(--brand-text)" }}>
            הפרטים שלי
          </span>
          <span className="block text-sm" style={{ color: "var(--brand-text-muted)" }}>
            {d.displayName && d.jobTitle && d.phone
              ? `${d.displayName} · ${d.jobTitle}. מתמלא אוטומטית בכל מענה חדש`
              : "ממלאים פעם אחת, ואז זה מתמלא לבד בכל מענה חדש"}
          </span>
        </span>
        <span className="material-symbols-rounded" aria-hidden>
          {open ? "expand_less" : "expand_more"}
        </span>
      </button>
      {open && (
        <div className="px-4 pb-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            {field("displayName", "שם מלא", { placeholder: "שם פרטי ומשפחה" })}
            {field("jobTitle", "תפקיד", { placeholder: "למשל: רכז/ת תוכנית" })}
            {field("phone", "טלפון ליצירת קשר", { type: "tel", placeholder: "050-0000000", dir: "ltr" })}
            {field("contactEmail", "מייל ליצירת קשר", { type: "email", placeholder: "name@example.com", dir: "ltr" })}
          </div>
          <button type="button" disabled={saving} onClick={() => void save()} className="av-btn av-btn-primary">
            {saving ? "שומר…" : "שמירה"}
          </button>
        </div>
      )}
    </section>
  );
}
