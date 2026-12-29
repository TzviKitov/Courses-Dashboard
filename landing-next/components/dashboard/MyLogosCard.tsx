"use client";

import { useCallback, useEffect, useState } from "react";
import { OptimizedImage } from "@/components/ui/OptimizedImage";
import { useToast } from "@/components/ui/Toast";
import { shrinkForUpload } from "@/lib/images/shrink";
import type { Logo } from "@/types/course";

/** Any guide can add a logo (a partner, a youth centre) without asking an admin. */
export function MyLogosCard() {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [logos, setLogos] = useState<Logo[]>([]);
  const [name, setName] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileKey, setFileKey] = useState(0);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await fetch("/api/logos", { cache: "no-store" }).then((r) => r.json());
      if (Array.isArray(data)) setLogos(data);
    } catch {
      // the form still works without the list
    }
  }, []);

  useEffect(() => {
    if (open) queueMicrotask(() => void load());
  }, [open, load]);

  const add = async () => {
    if (!name.trim() || !file) {
      toast("יש למלא שם ולבחור קובץ.", "error");
      return;
    }
    setSaving(true);
    try {
      const form = new FormData();
      form.set("name", name.trim());
      form.set("file", await shrinkForUpload(file));
      const res = await fetch("/api/logos", { method: "POST", body: form });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "ההעלאה נכשלה");
      setName("");
      setFile(null);
      setFileKey((k) => k + 1);
      toast("הלוגו נוסף. אפשר לבחור אותו ביצירת מענה", "success");
      await load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "ההעלאה נכשלה", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      className="mb-6 rounded-2xl border"
      style={{ background: "var(--brand-surface)", borderColor: "var(--brand-border)" }}
      aria-labelledby="my-logos"
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-3 p-4 text-start"
      >
        <span>
          <span id="my-logos" className="block font-bold" style={{ color: "var(--brand-text)" }}>
            הוספת לוגו
          </span>
          <span className="block text-sm" style={{ color: "var(--brand-text-muted)" }}>
            של שותף או של מרכז, כדי לבחור בו בבאנר ובדף המענה
          </span>
        </span>
        <span className="material-symbols-rounded" aria-hidden>
          {open ? "expand_less" : "expand_more"}
        </span>
      </button>
      {open && (
        <div className="px-4 pb-4 space-y-3">
          <p className="text-sm" style={{ color: "var(--brand-text-muted)" }}>
            הלוגו נכנס לספרייה המשותפת וכל הצוות רואה אותו. כדי להסיר לוגו פונים למנהל.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold" style={{ color: "var(--brand-text)" }}>
                שם הלוגו
              </span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={80}
                disabled={saving}
                placeholder="למשל: מתנ״ס גילה"
                className="h-11 px-3 rounded-lg border bg-white text-sm outline-none focus:ring-2"
                style={{ borderColor: "var(--brand-border)" }}
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold" style={{ color: "var(--brand-text)" }}>
                קובץ (PNG, JPG, SVG)
              </span>
              <input
                key={fileKey}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                disabled={saving}
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="h-11 text-sm file:me-2 file:h-11 file:px-3 file:rounded-lg file:border file:text-sm"
              />
            </label>
          </div>
          <button type="button" disabled={saving} onClick={() => void add()} className="av-btn av-btn-primary">
            {saving ? "מעלה…" : "הוספה"}
          </button>
          {logos.length > 0 && (
            <ul className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-6 gap-3 pt-2">
              {logos.map((logo) => (
                <li key={logo.id} className="rounded-lg border bg-white p-2" style={{ borderColor: "var(--brand-border)" }}>
                  <div className="relative h-12">
                    <OptimizedImage src={logo.url} alt="" fill sizes="120px" className="object-contain" />
                  </div>
                  <p className="mt-1 truncate text-center text-xs" style={{ color: "#334155" }} title={logo.name}>
                    {logo.name}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
