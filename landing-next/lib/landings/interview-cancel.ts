import { sendInterviewInvite } from "@/lib/email/interview-invite";
import { releaseSlot } from "@/lib/landings/interview-slots";
import { getSupabaseAdmin } from "@/lib/supabase/server";

/** A cancelled registration gives its interview time back; an approved one also leaves the calendars. */
export async function releaseInterviewOfCancelled(landingId: string, registrationId: string): Promise<void> {
  const admin = getSupabaseAdmin();
  const { data: slot } = await admin.from("interview_slots").select("*").eq("landing_id", landingId).eq("registration_id", registrationId).maybeSingle();
  if (!slot) return;
  await releaseSlot(slot.id as string);
  if (!slot.approved_at) return;
  const [{ data: landing }, { data: reg }] = await Promise.all([
    admin.from("landings").select("owner_id, course").eq("id", landingId).maybeSingle(),
    admin.from("registrations").select("id, full_name, phone, email").eq("id", registrationId).maybeSingle(),
  ]);
  if (!landing || !reg) return;
  await sendInterviewInvite({
    landingId,
    ownerId: landing.owner_id as string | null,
    course: (landing.course ?? {}) as Record<string, unknown>,
    registration: reg as { id: string; full_name: string; phone: string; email: string | null },
    startsAt: slot.starts_at as string,
    endsAt: slot.ends_at as string,
    cancelled: true,
  });
}
