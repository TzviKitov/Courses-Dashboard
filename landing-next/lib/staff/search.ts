import { listAdminAccounts, type AdminAccountRow } from "@/lib/admin/get-accounts";
import { getSupabaseAdmin } from "@/lib/supabase/server";

/**
 * The list for "invite a co-guide": active guides and admins, those who worked in the activity's
 * areas and domains first. Only name, email and those shared areas are returned, only to
 * signed-in staff, and never the person asking.
 */

export interface StaffSuggestion {
  name: string;
  email: string;
  /** The activity's areas, domains and departments this guide already worked in. */
  shared: string[];
}

export const MAX_RESULTS = 50;

type Row = Pick<AdminAccountRow, "id" | "display_name" | "role" | "status" | "email">;

/** Pure matching (tested). Shared areas first, then name matches before email matches, then alphabetical. */
export function matchStaff(
  rows: Row[],
  query: string,
  selfId?: string,
  areas: string[] = [],
  worked: Map<string, Set<string>> = new Map()
): StaffSuggestion[] {
  const q = query.trim().toLowerCase();
  const scored: { s: StaffSuggestion; rank: number }[] = [];
  for (const r of rows) {
    if (r.id === selfId) continue;
    if (r.status !== "active" || (r.role !== "instructor" && r.role !== "admin")) continue;
    if (!r.email) continue;
    const name = (r.display_name ?? "").trim();
    const nameHit = name.toLowerCase().includes(q);
    const emailHit = r.email.toLowerCase().includes(q);
    if (!nameHit && !emailHit) continue;
    const shared = areas.filter((a) => worked.get(r.id)?.has(a));
    scored.push({ s: { name, email: r.email, shared }, rank: nameHit ? 0 : 1 });
  }
  scored.sort(
    (a, b) =>
      b.s.shared.length - a.s.shared.length || a.rank - b.rank || (a.s.name || a.s.email).localeCompare(b.s.name || b.s.email, "he")
  );
  return scored.slice(0, MAX_RESULTS).map((x) => x.s);
}

/** Where each guide already works, from the activities they own or co-guide. */
async function areasByGuide(): Promise<Map<string, Set<string>>> {
  const admin = getSupabaseAdmin();
  const worked = new Map<string, Set<string>>();
  const byLanding = new Map<string, string[]>();
  const add = (userId: string | null, areas: string[] | undefined) => {
    if (!userId || !areas?.length) return;
    const set = worked.get(userId) ?? new Set<string>();
    areas.forEach((a) => set.add(a));
    worked.set(userId, set);
  };
  // the database returns at most 1000 rows at a time
  for (let from = 0; ; from += 1000) {
    const { data } = await admin.from("landings").select("id, owner_id, course").order("id").range(from, from + 999);
    for (const l of data ?? []) {
      const areas = (l.course as { programAreas?: unknown } | null)?.programAreas;
      if (!Array.isArray(areas)) continue;
      byLanding.set(l.id as string, areas as string[]);
      add(l.owner_id as string | null, areas as string[]);
    }
    if ((data?.length ?? 0) < 1000) break;
  }
  for (let from = 0; ; from += 1000) {
    const { data } = await admin.from("landing_instructors").select("landing_id, user_id").order("landing_id").range(from, from + 999);
    for (const r of data ?? []) add(r.user_id as string, byLanding.get(r.landing_id as string));
    if ((data?.length ?? 0) < 1000) break;
  }
  return worked;
}

// The account list reads every account, so it is kept for a minute and shared by all searches.
let cache: { at: number; rows: AdminAccountRow[]; worked: Map<string, Set<string>> } | null = null;
const TTL_MS = 60_000;

export async function searchStaff(query: string, selfId?: string, areas: string[] = []): Promise<StaffSuggestion[]> {
  if (!cache || Date.now() - cache.at > TTL_MS) {
    const [rows, worked] = await Promise.all([listAdminAccounts(), areasByGuide()]);
    cache = { at: Date.now(), rows, worked };
  }
  return matchStaff(cache.rows, query, selfId, areas, cache.worked);
}
