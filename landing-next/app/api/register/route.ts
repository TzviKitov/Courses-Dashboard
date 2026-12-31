import { attachRegistration, claimSlot, countFreeSlots, formatSlot, releaseSlot, type SlotRow } from "@/lib/landings/interview-slots";
import { getSupabaseAdmin, isSupabaseDbEnabled } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/supabase/ssr";
import { ensureProfile } from "@/lib/auth/profiles";
import { normalizeIsraeliPhone } from "@/lib/auth/phone";
import { logAuditEvent } from "@/lib/security/audit";
import { normalizeReferral } from "@/lib/landing/referral";
import { answersToText, cleanQuestions, composeNotes, validateAnswers } from "@/lib/landings/custom-questions";
import { sendRegistrationConfirmation } from "@/lib/email/registrant-emails";
import { getRegistrationState } from "@/lib/landings/availability";

interface RegisterPayload {
  landingId?: string;
  fullName?: string;
  phone?: string;
  email?: string;
  referral?: string;
  notes?: string;
  /** The interview slot the person picked (when the activity has an interview calendar). */
  interviewSlotId?: string;
  /** "No time suits me": register without a slot, and tell the guide. */
  interviewUnavailable?: boolean;
  interviewNote?: string;
  birthYear?: number;
  parentName?: string;
  parentPhone?: string;
  parentConsent?: boolean;
  marketingOptIn?: boolean;
  answers?: unknown;
}

/** Any real-looking number: mobile (normalised), landline or foreign. A parent must not be turned away over the format. */
function plausiblePhone(value: unknown): string {
  const raw = typeof value === "string" ? value.trim() : "";
  return normalizeIsraeliPhone(raw) || (raw.replace(/\D/g, "").length >= 7 ? raw : "");
}

function currentAgeFromBirthYear(year: number): number {
  const now = new Date();
  return now.getUTCFullYear() - year;
}

/**
 * POST /api/register
 *
 * Open to everyone, without an account and without a limit on the number of tries.
 * A signed-in person is linked to the registration by user_id.
 */
export async function POST(req: Request) {
  let body: RegisterPayload;
  try {
    body = await req.json();
  } catch {
    return Response.json(
      { success: false, error: "לא הצלחנו לקרוא את הטופס. רעננו ונסו שוב." },
      { status: 400 }
    );
  }

  if (!body.landingId || !body.fullName || !body.phone) {
    return Response.json(
      { success: false, error: "יש למלא שם וטלפון" },
      { status: 400 }
    );
  }

  const birthYear =
    typeof body.birthYear === "number"
      ? body.birthYear
      : typeof body.birthYear === "string"
        ? Number(body.birthYear)
        : NaN;
  const yearNow = new Date().getUTCFullYear();
  if (!Number.isInteger(birthYear) || birthYear < yearNow - 100 || birthYear > yearNow - 3) {
    return Response.json(
      { success: false, error: "יש למלא שנת לידה תקינה" },
      { status: 400 }
    );
  }

  const age = currentAgeFromBirthYear(birthYear);
  const isMinor = age < 18;
  if (isMinor) {
    const parentName =
      typeof body.parentName === "string" ? body.parentName.trim() : "";
    const parentPhone = plausiblePhone(body.parentPhone);
    if (!parentName || !parentPhone || !body.parentConsent) {
      return Response.json(
        {
          success: false,
          error:
            "לקטינים נדרשים שם הורה, טלפון הורה, והסכמה מפורשת לתיעוד התנהגות בפעילות",
        },
        { status: 400 }
      );
    }
  }

  // No account is needed to register. A signed-in person is still linked to the registration.
  const user = await getCurrentUser();

  let landing: { start_date: string | null; end_date: string | null; course: unknown; form: unknown } | null = null;
  if (isSupabaseDbEnabled()) {
    const { data: landingRow } = await getSupabaseAdmin()
      .from("landings")
      .select("start_date, end_date, course, form")
      .eq("id", body.landingId)
      .maybeSingle();
    const regState = landingRow
      ? getRegistrationState({
          startDate: landingRow.start_date,
          endDate: landingRow.end_date,
          courseType: (landingRow.course as { courseType?: string } | null)?.courseType,
        })
      : "open";
    if (regState !== "open") {
      return Response.json(
        {
          success: false,
          error: regState === "ended" ? "הפעילות הסתיימה" : "ההרשמה נסגרה",
          code: "REGISTRATION_CLOSED",
        },
        { status: 409 }
      );
    }
    landing = landingRow ?? null;
  }

  // Extra questions the guide added: checked on the server against the landing's own list.
  const landingForm = (landing?.form ?? {}) as { customQuestions?: unknown; notifyRegistrants?: unknown; requiresInterview?: unknown };
  const questions = cleanQuestions(landingForm.customQuestions);
  let answersText = "";
  if (questions.length > 0) {
    const checked = validateAnswers(questions, body.answers);
    if (!checked.ok) {
      return Response.json({ success: false, error: checked.error }, { status: 400 });
    }
    answersText = answersToText(questions, checked.answers);
  }

  // Interview calendar: the person takes one free slot. The claim is atomic, so nobody else can
  // get the same one; if anything below fails the slot is given back.
  let claimedSlot: SlotRow | null = null;
  let interviewText = "";
  const unavailable = landingForm.requiresInterview === true && body.interviewUnavailable === true;
  const unavailableNote = unavailable && typeof body.interviewNote === "string" ? body.interviewNote.replace(/\s+/g, " ").trim().slice(0, 300) : "";
  if (unavailable) interviewText = `ראיון: אף מועד לא מתאים${unavailableNote ? ` (${unavailableNote})` : ""}`;
  if (!unavailable && landingForm.requiresInterview === true && isSupabaseDbEnabled() && (Boolean(body.interviewSlotId) || (await countFreeSlots(body.landingId)) > 0)) {
    const slotId = typeof body.interviewSlotId === "string" ? body.interviewSlotId : "";
    if (!slotId) {
      return Response.json({ success: false, error: "בחרו מועד לראיון", code: "INTERVIEW_REQUIRED" }, { status: 400 });
    }
    claimedSlot = await claimSlot(slotId, body.landingId, user?.id ?? crypto.randomUUID());
    if (!claimedSlot) {
      return Response.json(
        { success: false, error: "המועד כבר נתפס. בחרו מועד אחר", code: "SLOT_TAKEN" },
        { status: 409 }
      );
    }
    interviewText = `ראיון: ${formatSlot(claimedSlot.starts_at)}`;
  }

  const phoneNorm = normalizeIsraeliPhone(body.phone) || body.phone.trim();
  const email =
    typeof body.email === "string" && body.email.trim()
      ? body.email.trim()
      : user?.email || null;

  if (user) {
    await ensureProfile({
      userId: user.id,
      displayName:
        body.fullName.trim() ||
        (user.user_metadata?.full_name as string | undefined) ||
        null,
      role: "student",
      status: "active",
      createdVia: user.phone
        ? "phone"
        : user.app_metadata?.provider === "azure"
          ? "azure"
          : user.app_metadata?.provider === "google"
            ? "google"
            : "email",
      phone: phoneNorm,
      preserveElevatedRole: true,
    });
  }

  let storedInDb = false;

  if (isSupabaseDbEnabled()) {
    try {
      const admin = getSupabaseAdmin();
      const parentPhoneNorm = isMinor
        ? plausiblePhone(body.parentPhone) || null
        : null;
      const { data: inserted, error } = await admin.from("registrations").insert({
        landing_id: body.landingId,
        full_name: body.fullName.trim(),
        phone: phoneNorm,
        email,
        referral: normalizeReferral(body.referral),
        notes: composeNotes(body.notes, [interviewText, answersText].filter(Boolean).join("\n")),
        user_id: user?.id ?? null,
        birth_year: birthYear,
        parent_name: isMinor ? String(body.parentName).trim() : null,
        parent_phone: parentPhoneNorm,
        parent_consent_at: isMinor ? new Date().toISOString() : null,
        marketing_opt_in: Boolean(body.marketingOptIn),
      }).select("id").maybeSingle();
      if (error) {
        console.error("Supabase registration insert failed:", error);
      } else {
        storedInDb = true;
        if (claimedSlot && inserted?.id) await attachRegistration(claimedSlot.id, inserted.id as string);
        if (unavailable && inserted?.id) {
          const { error: recordError } = await admin
            .from("interview_records")
            .insert({ registration_id: inserted.id, landing_id: body.landingId, unavailable: true, unavailable_note: unavailableNote || null });
          // the registration itself is saved, and the notes already say it
          if (recordError) console.error("interview record failed:", recordError.message);
        }
      }
    } catch (error) {
      console.error("Registration error:", error);
    }
  }

  if (!storedInDb && isSupabaseDbEnabled()) {
    if (claimedSlot) await releaseSlot(claimedSlot.id).catch(() => {});
    return Response.json(
      { success: false, error: "ההרשמה לא נשמרה. נסו שוב." },
      { status: 500 }
    );
  }

  // Confirmation email: only when the guide turned it on and the registrant gave an email.
  // It goes only to the verified email of the signed-in account, never to an address typed in
  // the form (that would let anyone make the site mail a stranger).
  if (landingForm.notifyRegistrants === true && user?.email) {
    void sendRegistrationConfirmation({
      to: user.email,
      fullName: body.fullName.trim(),
      course: (landing?.course ?? {}) as Record<string, unknown>,
      landingId: body.landingId,
    });
  }

  logAuditEvent({
    actorId: user?.id ?? null,
    action: "register",
    resourceType: "landing",
    resourceId: body.landingId,
    req,
  });

  return Response.json({ success: true });
}
