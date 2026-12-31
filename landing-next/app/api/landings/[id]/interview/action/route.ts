import { sendInterviewInvite, type InviteResult } from "@/lib/email/interview-invite";
import { authorizeInterviews } from "@/lib/landings/interview-auth";
import { setInterviewLine } from "@/lib/landings/interview-records";
import { claimSlot, formatSlot, israelToDate, releaseSlot } from "@/lib/landings/interview-slots";

export const dynamic = "force-dynamic";

interface Slot {
  id: string;
  starts_at: string;
  ends_at: string;
  registration_id: string | null;
  approved_at: string | null;
}

const COLUMNS = "id, starts_at, ends_at, registration_id, approved_at";
const bad = (error: string, status = 400) => Response.json({ success: false, error }, { status });

/** The guide approves a booked interview, gives a registrant a time (or another one), or cancels it. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await authorizeInterviews(id);
  if ("error" in auth) return auth.error;
  const { admin, landing, user } = auth;
  const body = (await req.json().catch(() => ({}))) as { action?: string; slotId?: string; registrationId?: string; date?: string; time?: string };

  const registration = async (regId: string) =>
    (await admin.from("registrations").select("id, full_name, phone, email, cancelled_at, user_id").eq("id", regId).eq("landing_id", id).maybeSingle()).data as
      | { id: string; full_name: string; phone: string; email: string | null; cancelled_at: string | null; user_id: string | null }
      | null;

  const invite = async (regId: string, slot: Slot, cancelled = false): Promise<InviteResult | null> => {
    const reg = await registration(regId);
    if (!reg) return null;
    try {
      return await sendInterviewInvite({
        landingId: id,
        ownerId: landing.owner_id as string | null,
        course: (landing.course ?? {}) as Record<string, unknown>,
        registration: reg,
        startsAt: slot.starts_at,
        endsAt: slot.ends_at,
        cancelled,
      });
    } catch (e) {
      console.error("interview invite failed:", e);
      return { guide: false, youth: "failed" };
    }
  };

  const one = async (slotId: string): Promise<Slot | null> =>
    ((await admin.from("interview_slots").select(COLUMNS).eq("id", slotId).eq("landing_id", id).maybeSingle()).data as Slot | null) ?? null;

  if (body.action === "approve") {
    if (!body.slotId) return bad("Missing slotId");
    // only a slot that is booked and not yet approved, so a double tap sends one invite
    const { data, error } = await admin
      .from("interview_slots")
      .update({ approved_at: new Date().toISOString(), approved_by: user.id })
      .eq("id", body.slotId)
      .eq("landing_id", id)
      .not("registration_id", "is", null)
      .is("approved_at", null)
      .select(COLUMNS)
      .maybeSingle();
    if (error) return bad(error.message, 500);
    if (!data) return bad("הראיון כבר אושר או בוטל. רעננו את הדף.", 409);
    const slot = data as Slot;
    return Response.json({ success: true, email: await invite(slot.registration_id!, slot) });
  }

  if (body.action === "release") {
    if (!body.slotId) return bad("Missing slotId");
    const slot = await one(body.slotId);
    if (!slot) return bad("Not found", 404);
    await releaseSlot(slot.id);
    let email: InviteResult | null = null;
    if (slot.registration_id) {
      await setInterviewLine(slot.registration_id, "ראיון: בוטל, בלי מועד");
      // only an approved interview sent an invite, so only then there is something to cancel
      if (slot.approved_at) email = await invite(slot.registration_id, slot, true);
    }
    return Response.json({ success: true, email });
  }

  // A time the guide typed (not in the calendar): use the slot that starts then, or open one.
  const slotAt = async (date: string, time: string): Promise<string | Response> => {
    const starts = /^\d{4}-\d{2}-\d{2}$/.test(date) && /^\d{2}:\d{2}$/.test(time) ? israelToDate(date, time) : null;
    if (!starts || !(starts.getTime() > Date.now())) return bad("בחרו תאריך ושעה בעתיד");
    const find = async () =>
      (await admin.from("interview_slots").select("id").eq("landing_id", id).eq("starts_at", starts.toISOString()).maybeSingle()).data as { id: string } | null;
    const existing = await find();
    if (existing) return existing.id;
    const { data: sample } = await admin.from("interview_slots").select("starts_at, ends_at").eq("landing_id", id).limit(1);
    const length = sample?.[0] ? Date.parse(sample[0].ends_at as string) - Date.parse(sample[0].starts_at as string) : 20 * 60000;
    const { error } = await admin
      .from("interview_slots")
      .insert({ landing_id: id, starts_at: starts.toISOString(), ends_at: new Date(starts.getTime() + length).toISOString() });
    const created = await find();
    return created ? created.id : bad(error?.message ?? "לא ניתן לקבוע את המועד", 500);
  };

  if (body.action === "assign") {
    if (!body.registrationId || !(body.slotId || (body.date && body.time))) return bad("Missing time or registrationId");
    const reg = await registration(body.registrationId);
    if (!reg || reg.cancelled_at) return bad("ההרשמה לא נמצאה או בוטלה", 404);
    const target = body.slotId ?? (await slotAt(body.date!, body.time!));
    if (typeof target !== "string") return target;
    const claimed = await claimSlot(target, id, reg.user_id ?? crypto.randomUUID());
    if (!claimed) return bad("המועד כבר נתפס. בחרו מועד אחר", 409);

    const { data: previous } = await admin.from("interview_slots").select(COLUMNS).eq("landing_id", id).eq("registration_id", reg.id);
    const { error } = await admin
      .from("interview_slots")
      .update({ registration_id: reg.id, approved_at: new Date().toISOString(), approved_by: user.id })
      .eq("id", claimed.id);
    if (error) {
      await releaseSlot(claimed.id);
      return bad(error.message, 500);
    }
    // the old time is freed; the new invite has the same calendar id, so it moves the event
    for (const old of (previous ?? []) as Slot[]) await releaseSlot(old.id);
    await admin.from("interview_records").update({ unavailable: false, unavailable_note: null }).eq("registration_id", reg.id);
    await setInterviewLine(reg.id, `ראיון: ${formatSlot(claimed.starts_at)}`);
    const slot = await one(claimed.id);
    return Response.json({ success: true, email: slot ? await invite(reg.id, slot) : null });
  }

  return bad("Unknown action");
}
