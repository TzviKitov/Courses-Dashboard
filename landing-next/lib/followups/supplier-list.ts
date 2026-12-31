import type { Supplier } from "./model";

/** What one activity wrote about its suppliers, with where the activity belongs. */
export interface SupplierSource {
  landingId: string;
  title: string;
  guide: string;
  /** Areas, domains and departments of the activity. */
  areas: string[];
  sector: string;
  suppliers: Supplier[];
}

export interface SupplierSummary {
  name: string;
  /** Average of the ratings given, null when nobody rated. */
  rating: number | null;
  ratings: number;
  areas: string[];
  sectors: string[];
  what: string[];
  contacts: string[];
  entries: { landingId: string; title: string; guide: string; rating: number | null; opinion: string }[];
}

const keyOf = (name: string) => name.replace(/["'״׳.\-]/g, "").replace(/\s+/g, " ").trim().toLowerCase();

/** One row per supplier across activities, best rated first; unrated ones after them. */
export function summarizeSuppliers(sources: SupplierSource[]): SupplierSummary[] {
  const byName = new Map<string, SupplierSummary & { sum: number }>();
  const add = (list: string[], value: string) => {
    if (value && !list.includes(value)) list.push(value);
  };
  for (const source of sources) {
    for (const s of source.suppliers) {
      const key = keyOf(s.name);
      if (!key) continue;
      let row = byName.get(key);
      if (!row) {
        row = { name: s.name.trim(), rating: null, ratings: 0, sum: 0, areas: [], sectors: [], what: [], contacts: [], entries: [] };
        byName.set(key, row);
      }
      if (s.rating) {
        row.sum += s.rating;
        row.ratings += 1;
        row.rating = Math.round((row.sum / row.ratings) * 10) / 10;
      }
      source.areas.forEach((a) => add(row.areas, a));
      add(row.sectors, source.sector);
      add(row.what, s.what.trim());
      add(row.contacts, s.contact.trim());
      row.entries.push({ landingId: source.landingId, title: source.title, guide: source.guide, rating: s.rating ?? null, opinion: s.opinion });
    }
  }
  return [...byName.values()]
    .map((r): SupplierSummary => ({ name: r.name, rating: r.rating, ratings: r.ratings, areas: r.areas, sectors: r.sectors, what: r.what, contacts: r.contacts, entries: r.entries }))
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || b.ratings - a.ratings || b.entries.length - a.entries.length || a.name.localeCompare(b.name, "he"));
}
