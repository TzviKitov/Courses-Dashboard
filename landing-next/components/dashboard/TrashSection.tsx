"use client";

import { useCallback, useEffect, useState } from "react";
import { useToast } from "@/components/ui/Toast";

interface Item {
  id: string;
  title: string;
  deletedAt: string;
  daysLeft: number;
  registrations: number;
}

/** Deleted in the last 30 days: restore with one button, with the registrations and the same link. */
export function TrashSection() {
  const { toast } = useToast();
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    fetch("/api/landings/trash", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => setItems(Array.isArray(j.items) ? j.items : []))
      .catch(() => {});
  }, []);
  useEffect(load, [load]);

  const restore = async (item: Item) => {
    setBusy(item.id);
    try {
      const res = await fetch(`/api/landings/trash/${encodeURIComponent(item.id)}/restore`, { method: "POST" });
      const j = await res.json();
      if (!res.ok || !j.success) throw new Error(j.error || "השחזור נכשל");
      toast(`"${item.title}" שוחזר`, "success");
      // the page lists the restored activity above
      window.location.reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : "השחזור נכשל", "error");
      setBusy(null);
    }
  };

  if (items.length === 0) return null;

  return (
    <section className="mt-12" aria-labelledby="trash-title">
      <h2 id="trash-title" className="text-lg font-bold mb-1" style={{ color: "var(--brand-text)" }}>
        נמחקו לאחרונה
      </h2>
      <p className="text-sm mb-4" style={{ color: "var(--brand-text-muted)" }}>
        אפשר לשחזר עד 30 יום מהמחיקה, כולל הנרשמים והקישור המקורי.
      </p>
      <ul className="grid gap-2">
        {items.map((item) => (
          <li
            key={item.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3"
            style={{ background: "var(--brand-surface)", borderColor: "var(--brand-border)" }}
          >
            <span className="min-w-0">
              <span className="block font-semibold truncate" style={{ color: "var(--brand-text)" }}>
                {item.title}
              </span>
              <span className="block text-xs" style={{ color: "var(--brand-text-muted)" }}>
                {item.registrations > 0 ? `${item.registrations} נרשמים · ` : ""}נשארו {item.daysLeft} ימים לשחזור
              </span>
            </span>
            <button type="button" disabled={busy === item.id} onClick={() => void restore(item)} className="av-btn av-btn-secondary">
              {busy === item.id ? "משחזר…" : "שחזור"}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
