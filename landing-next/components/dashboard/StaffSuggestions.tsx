"use client";

import { useEffect, useState } from "react";

export interface StaffSuggestion {
  name: string;
  email: string;
  shared?: string[];
}

/** The guides to choose from: the whole list when the field opens, narrowed while typing. */
export function useStaffSuggestions(query: string, enabled = true, areas: string[] = []): StaffSuggestion[] {
  const [items, setItems] = useState<StaffSuggestion[]>([]);
  const q = query.trim();
  const params = new URLSearchParams([["q", q], ...areas.map((a) => ["area", a])]).toString();

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    const timer = setTimeout(() => {
      fetch(`/api/staff/search?${params}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          if (live) setItems(Array.isArray(j?.items) ? j.items : []);
        })
        .catch(() => {
          if (live) setItems([]);
        });
    }, q ? 250 : 0);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [q, params, enabled]);

  // nothing is shown when closed, whatever the last answer was
  return enabled ? items : [];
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
  const near = items.filter((s) => s.shared?.length);
  const rest = items.filter((s) => !s.shared?.length);
  const groups = near.length
    ? [
        { title: "מהאזורים והתחומים של המענה", list: near },
        { title: "שאר המדריכים", list: rest },
      ]
    : [{ title: label, list: rest }];
  return (
    <ul
      role="listbox"
      aria-label={label}
      // keeps the field focused while the list is scrolled
      onMouseDown={(e) => e.preventDefault()}
      className="absolute z-20 mt-1 w-full min-w-72 max-h-72 overflow-auto rounded-xl border bg-white shadow-lg"
      style={{ borderColor: "var(--brand-border, #e2e8f0)" }}
    >
      {groups.flatMap((g) =>
        g.list.length === 0
          ? []
          : [
              <li key={g.title} role="presentation" className="sticky top-0 bg-gray-100 px-4 py-1.5 text-xs font-bold text-gray-700">
                {g.title}
              </li>,
              ...g.list.map((s) => (
                <li key={s.email} role="option" aria-selected="false">
                  <button type="button" onClick={() => onPick(s)} className="w-full text-start px-4 py-2.5 min-h-12 hover:bg-gray-50 flex flex-col">
                    <span className="text-sm font-semibold text-gray-900">{s.name || s.email}</span>
                    {s.name ? (
                      <span className="text-xs text-gray-500" dir="ltr">
                        {s.email}
                      </span>
                    ) : null}
                    {s.shared?.length ? <span className="text-xs text-gray-600">{s.shared.join(" · ")}</span> : null}
                  </button>
                </li>
              )),
            ]
      )}
    </ul>
  );
}
