import { getSupabaseAdmin } from "@/lib/supabase/server";
import { resolveOwnerEmails } from "@/lib/admin/owner-emails";
import { isLastRegistrationDay } from "@/lib/landings/availability";
import {
  addDays,
  computeFollowupDueDates,
  toIsoDate,
} from "@/lib/followups/dates";
import { dueMissing, participantsByLanding } from "@/lib/followups/missing";
import { listLandingInstructorIds } from "@/lib/auth/profiles";
import {
  buildClosingEmail,
  buildCourseOpenEmail,
  buildFormEmail,
  sendEmail,
} from "@/lib/email/provider";
import { sendPendingInterviewReminders } from "@/lib/email/interview-invite";
import { getServerBaseUrlFromEnv } from "@/lib/server-base-url";
import type {
  EmailOutboxType,
  LandingRow,
} from "@/lib/supabase/types";

const FORM_STAGE = { form1: "accept", form2: "finish", form3: "follow" } as const;

const FORM_LABELS: Record<"form1" | "form2" | "form3", string> = {
  form1: "קבלה לנרשמים",
  form2: "סיום המענה",
  form3: "השמה / מעקב",
};

type PrimaryType = "course_open" | "form1" | "form2" | "form3";

function reminderType(primary: PrimaryType): EmailOutboxType {
  return `reminder_${primary}` as EmailOutboxType;
}

function contactEmailFromLanding(landing: LandingRow): string | null {
  const email = landing.course?.contactEmail;
  if (typeof email === "string" && email.includes("@")) {
    return email.trim().toLowerCase();
  }
  return null;
}

async function recipientsForLanding(
  landing: LandingRow
): Promise<string[]> {
  const set = new Set<string>();
  const guides = [...(landing.owner_id ? [landing.owner_id] : []), ...(await listLandingInstructorIds(landing.id))];
  if (guides.length) {
    const map = await resolveOwnerEmails(guides);
    for (const id of guides) {
      const email = map.get(id);
      if (email && email !== "—" && email.includes("@")) set.add(email.toLowerCase());
    }
  }
  const contact = contactEmailFromLanding(landing);
  if (contact) set.add(contact);
  return [...set];
}

function baseUrl(): string {
  return getServerBaseUrlFromEnv() || "http://localhost:3000";
}

/**
 * Daily cron: enqueue due emails + send pending outbox rows.
 */
export async function runFollowupCron(now: Date = new Date()): Promise<{
  enqueued: number;
  sent: number;
  failed: number;
}> {
  const admin = getSupabaseAdmin();
  const today = toIsoDate(now);

  const { data: landings, error } = await admin
    .from("landings")
    .select("*")
    .not("start_date", "is", null);

  if (error) throw new Error(error.message);

  let enqueued = 0;

  const everyone = await participantsByLanding((landings ?? []).map((l) => (l as LandingRow).id));

  for (const raw of landings ?? []) {
    const landing = raw as LandingRow;
    const dues = computeFollowupDueDates(landing.start_date, landing.end_date, landing.course?.courseType);
    const missing = dueMissing(landing.start_date, landing.end_date, everyone.get(landing.id) ?? [], now, landing.course?.courseType);
    const recipients = await recipientsForLanding(landing);
    if (recipients.length === 0) continue;

    const scheduleIfDue = async (
      primary: PrimaryType,
      due: Date | null
    ) => {
      if (!due) return;
      if (toIsoDate(due) > today) return;
      // no "please fill" for an empty or already filled list; it goes out once something is missing
      if (primary !== "course_open" && !missing.some((m) => m.stage === FORM_STAGE[primary])) return;
      // an opening mail long after the opening is noise (a guide who joined later, say)
      if (primary === "course_open" && toIsoDate(addDays(due, 14)) < today) return;

      for (const recipient of recipients) {
        const { error: insertError } = await admin.from("email_outbox").insert({
          landing_id: landing.id,
          email_type: primary,
          recipient,
          scheduled_for: due.toISOString(),
          status: "pending",
        });
        // unique violation = already enqueued
        if (!insertError) enqueued += 1;
      }
    };

    await scheduleIfDue("course_open", dues.courseOpen);
    await scheduleIfDue("form1", dues.form1);
    await scheduleIfDue("form2", dues.form2);
    await scheduleIfDue("form3", dues.form3);
  }

  // Last day of registration: ask the guide whether to extend. The daily run and the
  // idempotency key make it one mail per activity and date, without a new outbox type.
  for (const raw of landings ?? []) {
    const landing = raw as LandingRow;
    const lastDay = isLastRegistrationDay(
      {
        startDate: landing.start_date,
        endDate: landing.end_date,
        courseType: landing.course?.courseType,
      },
      now
    );
    if (!lastDay) continue;
    const content = buildClosingEmail({
      courseTitle: landing.course?.title || "מענה",
      editUrl: `${baseUrl()}/dashboard/my/${landing.id}/edit`,
    });
    for (const recipient of await recipientsForLanding(landing)) {
      const result = await sendEmail({
        to: recipient,
        ...content,
        idempotencyKey: `closing/${landing.id}/${landing.start_date}/${recipient}`,
      });
      if (!result.ok) console.error("closing reminder failed:", landing.id, result.error);
    }
  }

  // Interviews waiting for the guide's approval: one mail a day until they are approved.
  try {
    await sendPendingInterviewReminders(now);
  } catch (e) {
    console.error("interview reminders failed:", e);
  }

  // Reminders: for sent primary emails older than 7 days, if form not submitted
  const { data: sentPrimaries } = await admin
    .from("email_outbox")
    .select("*")
    .in("email_type", ["course_open", "form1", "form2", "form3"])
    .eq("status", "sent")
    .is("reminder_of", null);

  for (const row of sentPrimaries ?? []) {
    if (!row.sent_at) continue;
    const reminderAt = addDays(new Date(row.sent_at), 7);
    if (toIsoDate(reminderAt) > today) continue;

    const primary = row.email_type as PrimaryType;
    if (primary === "course_open") continue; // no "submit" for open pack

    // remind only while something is still missing
    const { data: landing } = await admin.from("landings").select("start_date, end_date, course").eq("id", row.landing_id).maybeSingle();
    if (!landing) continue;
    const people = (await participantsByLanding([row.landing_id])).get(row.landing_id) ?? [];
    const missing = dueMissing(landing.start_date, landing.end_date, people, now, (landing.course as LandingRow["course"])?.courseType);
    if (!missing.some((m) => m.stage === FORM_STAGE[primary])) continue;

    const rType = reminderType(primary);
    const { error: remError } = await admin.from("email_outbox").insert({
      landing_id: row.landing_id,
      email_type: rType,
      recipient: row.recipient,
      scheduled_for: reminderAt.toISOString(),
      reminder_of: row.id,
      status: "pending",
    });
    if (!remError) enqueued += 1;
  }

  // Send pending (and previously failed) jobs that are due
  const { data: pending } = await admin
    .from("email_outbox")
    .select("*")
    .in("status", ["pending", "failed"])
    .lte("scheduled_for", now.toISOString())
    .order("scheduled_for", { ascending: true })
    .limit(100);

  let sent = 0;
  let failed = 0;
  const origin = baseUrl();

  for (const job of pending ?? []) {
    const { data: landingRaw } = await admin
      .from("landings")
      .select("*")
      .eq("id", job.landing_id)
      .maybeSingle();

    if (!landingRaw) {
      await admin
        .from("email_outbox")
        .update({ status: "skipped", error: "landing missing" })
        .eq("id", job.id);
      continue;
    }

    const landing = landingRaw as LandingRow;
    const title = landing.course?.title || "מענה";
    const emailType = job.email_type as EmailOutboxType;
    const isReminder = emailType.startsWith("reminder_");
    const baseType = (
      isReminder ? emailType.replace("reminder_", "") : emailType
    ) as PrimaryType;

    let subject = "";
    let html = "";
    let text = "";

    try {
      if (baseType === "course_open") {
        const content = buildCourseOpenEmail({
          courseTitle: title,
          landingUrl: `${origin}/l/${landing.id}`,
          registrantsUrl: `${origin}/dashboard/my/${landing.id}/registrants`,
          bannerUrl:
            landing.assets?.bannerFullUrl || landing.assets?.bannerThumbUrl,
        });
        subject = content.subject;
        html = content.html;
        text = content.text;
      } else {
        const formUrl = `${origin}/dashboard/my/${landing.id}/followup?tab=${FORM_STAGE[baseType]}`;
        const content = buildFormEmail({
          formLabel: FORM_LABELS[baseType],
          courseTitle: title,
          formUrl,
          isReminder,
          recipientEmail: job.recipient,
        });
        subject = content.subject;
        html = content.html;
        text = content.text;
      }

      const result = await sendEmail({
        to: job.recipient,
        subject,
        html,
        text,
        idempotencyKey: `outbox/${job.id}`,
      });

      if (!result.ok) {
        failed += 1;
        await admin
          .from("email_outbox")
          .update({
            status: "failed",
            error: result.error ?? "send failed",
          })
          .eq("id", job.id);
      } else {
        sent += 1;
        await admin
          .from("email_outbox")
          .update({
            status: result.skipped ? "skipped" : "sent",
            sent_at: new Date().toISOString(),
            provider_message_id: result.id ?? null,
            error: result.skipped ? "RESEND_API_KEY missing" : null,
          })
          .eq("id", job.id);
      }
    } catch (e) {
      failed += 1;
      await admin
        .from("email_outbox")
        .update({
          status: "failed",
          error: e instanceof Error ? e.message : "unknown",
        })
        .eq("id", job.id);
    }
  }

  return { enqueued, sent, failed };
}
