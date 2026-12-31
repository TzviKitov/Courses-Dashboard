import { getSupabaseAdmin } from "@/lib/supabase/server";

/**
 * Interview calendar. The guide opens days and hours; the activity is cut into fixed-length
 * slots; each registrant takes one free slot. A slot can be taken by only one person: the
 * claim is a single atomic update (see claimSlot).
 */

import {
  MAX_SLOTS,
  generateSlots,
  type InterviewConfig,
} from "@/lib/landings/interview-time";

export * from "@/lib/landings/interview-time";

// ---------- database ----------

export interface SlotRow {
  id: string;
  landing_id: string;
  starts_at: string;
  ends_at: string;
  registration_id: string | null;
  booked_by: string | null;
}

const MISSING_TABLE = /does not exist|schema cache|42P01/i;

/** Make the stored slots match the config: add new ones, remove free ones that are gone, never touch booked ones. */
export async function syncSlots(landingId: string, config: InterviewConfig): Promise<{ total: number; booked: number }> {
  const admin = getSupabaseAdmin();
  const wanted = generateSlots(config);
  const { data: existing, error } = await admin.from("interview_slots").select("id, starts_at, booked_by").eq("landing_id", landingId);
  if (error) throw error;
  const have = new Map((existing ?? []).map((r) => [new Date(r.starts_at as string).toISOString(), r as { id: string; booked_by: string | null }]));
  const wantedKeys = new Set(wanted.map((s) => s.startsAt));

  const toDelete = [...have.entries()].filter(([k, r]) => !wantedKeys.has(k) && !r.booked_by).map(([, r]) => r.id);
  if (toDelete.length) {
    const { error: delError } = await admin.from("interview_slots").delete().in("id", toDelete);
    if (delError) throw delError;
  }
  const toAdd = wanted.filter((s) => !have.has(s.startsAt)).map((s) => ({ landing_id: landingId, starts_at: s.startsAt, ends_at: s.endsAt }));
  if (toAdd.length) {
    const { error: addError } = await admin.from("interview_slots").insert(toAdd);
    if (addError) throw addError;
  }
  const booked = [...have.values()].filter((r) => r.booked_by).length;
  return { total: wanted.length + [...have.entries()].filter(([k, r]) => !wantedKeys.has(k) && r.booked_by).length, booked };
}

/** Future slots with whether each is free. No names: this list is public. */
export async function listPublicSlots(landingId: string): Promise<{ id: string; startsAt: string; free: boolean }[]> {
  const { data, error } = await getSupabaseAdmin()
    .from("interview_slots")
    .select("id, starts_at, booked_by")
    .eq("landing_id", landingId)
    .gt("starts_at", new Date().toISOString())
    .order("starts_at", { ascending: true })
    .limit(MAX_SLOTS);
  if (error) {
    if (MISSING_TABLE.test(error.message)) return [];
    throw error;
  }
  return (data ?? []).map((r) => ({ id: r.id as string, startsAt: r.starts_at as string, free: !r.booked_by }));
}

/** Future times nobody has taken yet. A full calendar must not block registration. */
export async function countFreeSlots(landingId: string): Promise<number> {
  const { count, error } = await getSupabaseAdmin()
    .from("interview_slots")
    .select("id", { count: "exact", head: true })
    .eq("landing_id", landingId)
    .is("booked_by", null)
    .gt("starts_at", new Date().toISOString());
  if (error) {
    if (MISSING_TABLE.test(error.message)) return 0;
    throw error;
  }
  return count ?? 0;
}

export async function countSlots(landingId: string): Promise<number> {
  const { count, error } = await getSupabaseAdmin()
    .from("interview_slots")
    .select("id", { count: "exact", head: true })
    .eq("landing_id", landingId)
    .gt("starts_at", new Date().toISOString());
  if (error) {
    if (MISSING_TABLE.test(error.message)) return 0;
    throw error;
  }
  return count ?? 0;
}

/**
 * Take a slot for a person. One atomic update: it only succeeds while nobody holds the slot,
 * so two people can never get the same one. Returns the slot, or null when it is gone.
 */
export async function claimSlot(slotId: string, landingId: string, userId: string): Promise<SlotRow | null> {
  const { data, error } = await getSupabaseAdmin()
    .from("interview_slots")
    .update({ booked_by: userId, booked_at: new Date().toISOString() })
    .eq("id", slotId)
    .eq("landing_id", landingId)
    .is("booked_by", null)
    .gt("starts_at", new Date().toISOString())
    .select("*")
    .maybeSingle();
  if (error) throw error;
  return (data as SlotRow | null) ?? null;
}

export async function attachRegistration(slotId: string, registrationId: string): Promise<void> {
  await getSupabaseAdmin().from("interview_slots").update({ registration_id: registrationId }).eq("id", slotId);
}

export async function releaseSlot(slotId: string): Promise<void> {
  await getSupabaseAdmin().from("interview_slots").update({ booked_by: null, registration_id: null, booked_at: null }).eq("id", slotId);
  // separate, so freeing a slot works also before the approval columns exist
  await getSupabaseAdmin().from("interview_slots").update({ approved_at: null, approved_by: null }).eq("id", slotId);
}
