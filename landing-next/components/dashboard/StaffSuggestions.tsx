"use client";

import { useEffect, useState } from "react";

export interface StaffSuggestion {
  name: string;
  email: string;
}

/** Looks up existing guides while the person types (after a short pause, from 2 characters). */
export function useStaffSuggestions(query: string, enabled = true): StaffSuggestion[] {
  const [items, setItems] = useState<StaffSuggestion[]>([]);
  const q = query.trim();
  const active = enabled && q.length >= 2;

  useEffect(() => {
    if (!active) return;
    let live = true;
    const timer = setTimeout(() => {
      fetch(`/api/staff/search?q=${encodeURIComponent(q)}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          if (live) setItems(Array.isArray(j?.items) ? j.items : []);
        })
        .catch(() => {
          if (live) setItems([]);
        });
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [q, active]);

  // nothing is shown for a short or disabled query, whatever the last answer was
  return active ? items : [];
}

/** The list under the field: tap a person to fill in their name and email. */
export function StaffSuggestionList({
  items,
  onPick,
  label = "מדריכים קיימים במערכת",
}: {
  items: StaffSuggestion[];
  onPick: (s: StaffSuggestion) => void;
  label?: string;
}) {
  if (items.length === 0) return null;
  return (
    <ul
      role="listbox"
      aria-label={label}
      className="absolute z-20 mt-1 w-full max-h-64 overflow-auto rounded-xl border bg-white shadow-lg"
      style={{ borderColor: "var(--brand-border, #e2e8f0)" }}
    >
      {items.map((s) => (
        <li key={s.email} role="option" aria-selected="false">
          <button
            type="button"
            // onMouseDown so the choice lands before the field loses focus
            onMouseDown={(e) => {
              e.preventDefault();
              onPick(s);
            }}
            className="w-full text-start px-4 py-2.5 min-h-12 hover:bg-gray-50 flex flex-col"
          >
            <span className="text-sm font-semibold text-gray-900">{s.name || s.email}</span>
            {s.name ? (
              <span className="text-xs text-gray-500" dir="ltr">
                {s.email}
              </span>
            ) : null}
          </button>
        </li>
      ))}
    </ul>
  );
}
