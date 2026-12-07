import { listAdminAccounts, type AdminAccountRow } from "@/lib/admin/get-accounts";

/**
 * Suggestions for "invite a co-guide": existing active guides and admins, found by name or email.
 * Only name and email are returned, only to signed-in staff, and never the person asking.
 */

export interface StaffSuggestion {
  name: string;
  email: string;
}

export const MIN_QUERY = 2;
export const MAX_RESULTS = 8;

type Row = Pick<AdminAccountRow, "id" | "display_name" | "role" | "status" | "email">;

/** Pure matching (tested). Name matches rank before email matches, then alphabetical. */
export function matchStaff(rows: Row[], query: string, selfId?: string): StaffSuggestion[] {
  const q = query.trim().toLowerCase();
  if (q.length < MIN_QUERY) return [];
  const scored: { s: StaffSuggestion; rank: number }[] = [];
  for (const r of rows) {
    if (r.id === selfId) continue;
    if (r.status !== "active" || (r.role !== "instructor" && r.role !== "admin")) continue;
    if (!r.email) continue;
    const name = (r.display_name ?? "").trim();
    const nameHit = name.toLowerCase().includes(q);
    const emailHit = r.email.toLowerCase().includes(q);
    if (!nameHit && !emailHit) continue;
    scored.push({ s: { name, email: r.email }, rank: nameHit ? 0 : 1 });
  }
  scored.sort((a, b) => a.rank - b.rank || (a.s.name || a.s.email).localeCompare(b.s.name || b.s.email, "he"));
  return scored.slice(0, MAX_RESULTS).map((x) => x.s);
}

// The account list reads every account, so it is kept for a minute and shared by all searches.
let cache: { at: number; rows: AdminAccountRow[] } | null = null;
const TTL_MS = 60_000;

export async function searchStaff(query: string, selfId?: string): Promise<StaffSuggestion[]> {
  if (query.trim().length < MIN_QUERY) return [];
  if (!cache || Date.now() - cache.at > TTL_MS) {
    cache = { at: Date.now(), rows: await listAdminAccounts() };
  }
  return matchStaff(cache.rows, query, selfId);
}
