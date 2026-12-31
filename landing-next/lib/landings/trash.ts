import { getSupabaseAdmin } from "@/lib/supabase/server";

/**
 * A deleted activity is first copied (with its registrations and other linked rows) into
 * `deleted_landings` and kept for 30 days. Nothing is deleted if the copy fails.
 */

export const TRASH_DAYS = 30;

/** Tables whose rows go with the activity (they are removed together with it by the database). */
const LINKED_TABLES = [
  "registrations",
  "registration_attachments",
  "landing_instructors",
  "landing_followups",
  "co_guide_requests",
  "likes",
  // after registrations: they point to them
  "interview_settings",
  "interview_slots",
  "interview_records",
  "followup_questions",
  "followup_answers",
] as const;

type Row = Record<string, unknown>;

export interface TrashItem {
  id: string;
  title: string;
  deletedAt: string;
  daysLeft: number;
  registrations: number;
}

export function daysLeft(deletedAt: string, now = new Date()): number {
  const passed = (now.getTime() - new Date(deletedAt).getTime()) / 86_400_000;
  return Math.max(0, Math.ceil(TRASH_DAYS - passed));
}

/** Copy the activities to the trash. Returns an error text, or null when everything is saved. */
export async function snapshotLandings(ids: string[], deletedBy: string): Promise<string | null> {
  const admin = getSupabaseAdmin();
  for (const id of ids) {
    const { data: landing, error } = await admin.from("landings").select("*").eq("id", id).maybeSingle();
    if (error) return `לא ניתן לקרוא את המענה לפני המחיקה: ${error.message}`;
    if (!landing) continue;

    const tables: Record<string, Row[]> = {};
    for (const table of LINKED_TABLES) {
      // the database returns at most 1000 rows at a time
      const rows: Row[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error: tableError } = await admin.from(table).select("*").eq("landing_id", id).range(from, from + 999);
        // a table that does not exist in this project has nothing to keep
        if (tableError && !/does not exist|schema cache|42P01/i.test(tableError.message)) {
          return `לא ניתן לשמור עותק (${table}): ${tableError.message}`;
        }
        rows.push(...((data ?? []) as Row[]));
        if ((data?.length ?? 0) < 1000) break;
      }
      if (rows.length) tables[table] = rows;
    }

    const course = (landing as Row).course as { title?: string } | undefined;
    const { error: saveError } = await admin.from("deleted_landings").upsert({
      id,
      title: course?.title ?? null,
      owner_id: (landing as Row).owner_id ?? null,
      deleted_by: deletedBy,
      deleted_at: new Date().toISOString(),
      snapshot: { landing, tables },
    });
    if (saveError) return `לא ניתן לשמור עותק לפני המחיקה: ${saveError.message}`;
  }
  return null;
}

/** Remove copies older than 30 days. Best effort. */
export async function purgeOldTrash(): Promise<void> {
  const cutoff = new Date(Date.now() - TRASH_DAYS * 86_400_000).toISOString();
  await getSupabaseAdmin().from("deleted_landings").delete().lt("deleted_at", cutoff);
}

export async function listTrash(userId: string, isAdminUser: boolean): Promise<TrashItem[]> {
  await purgeOldTrash().catch(() => {});
  const admin = getSupabaseAdmin();
  let query = admin
    .from("deleted_landings")
    .select("id, title, deleted_at, snapshot, owner_id, deleted_by")
    .order("deleted_at", { ascending: false })
    .limit(100);
  if (!isAdminUser) query = query.or(`owner_id.eq.${userId},deleted_by.eq.${userId}`);
  const { data, error } = await query;
  if (error) {
    if (/does not exist|schema cache|42P01/i.test(error.message)) return [];
    throw error;
  }
  return (data ?? []).map((r) => {
    const snap = r.snapshot as { tables?: Record<string, Row[]> } | null;
    return {
      id: r.id as string,
      title: (r.title as string | null) || "ללא כותרת",
      deletedAt: r.deleted_at as string,
      daysLeft: daysLeft(r.deleted_at as string),
      registrations: snap?.tables?.registrations?.length ?? 0,
    };
  });
}

/** Bring an activity back under the same id (same link), with its registrations. */
export async function restoreLanding(
  id: string,
  userId: string,
  isAdminUser: boolean
): Promise<{ ok: true; restored: Record<string, number> } | { ok: false; error: string; status: number }> {
  const admin = getSupabaseAdmin();
  const { data: row, error } = await admin.from("deleted_landings").select("*").eq("id", id).maybeSingle();
  if (error || !row) return { ok: false, error: "העותק לא נמצא", status: 404 };
  if (!isAdminUser && row.owner_id !== userId && row.deleted_by !== userId) {
    return { ok: false, error: "אין הרשאה", status: 403 };
  }
  if (daysLeft(row.deleted_at as string) <= 0) return { ok: false, error: "עברו 30 יום, אי אפשר לשחזר", status: 410 };

  const snap = row.snapshot as { landing: Row; tables?: Record<string, Row[]> };
  const { data: existing } = await admin.from("landings").select("id").eq("id", id).maybeSingle();
  if (existing) return { ok: false, error: "המענה כבר קיים", status: 409 };

  const { error: insertError } = await admin.from("landings").insert(snap.landing);
  if (insertError) return { ok: false, error: `השחזור נכשל: ${insertError.message}`, status: 500 };

  const restored: Record<string, number> = {};
  for (const table of LINKED_TABLES) {
    const rows = snap.tables?.[table];
    if (!rows?.length) continue;
    const { error: rowsError } = await admin.from(table).upsert(rows as never[]);
    if (rowsError) console.warn(`restore ${table} failed:`, rowsError.message);
    else restored[table] = rows.length;
  }
  await admin.from("deleted_landings").delete().eq("id", id);
  return { ok: true, restored };
}
