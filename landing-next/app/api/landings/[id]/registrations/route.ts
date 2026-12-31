import { sheetPhone } from "@/lib/auth/phone";
import { ownQuestionColumns } from "@/lib/followups/questions";
import { releaseInterviewOfCancelled } from "@/lib/landings/interview-cancel";
import { getCurrentUser, getSupabaseServer } from "@/lib/supabase/ssr";
import { canSeeInterviewAnswers } from "@/lib/landings/interview-auth";
import { interviewColumns, loadInterviewExport } from "@/lib/landings/interview-export";
import { csvEscape } from "@/lib/security/csv";
import { cleanQuestions, splitAnswers, type CustomQuestion } from "@/lib/landings/custom-questions";
import { getSupabaseAdmin, isSupabaseDbEnabled } from "@/lib/supabase/server";
import type { RegistrationRow } from "@/lib/supabase/types";
import { requireLandingAccess } from "@/lib/followups/access";
import {
  computeFollowupDueDates,
  isFormWindowOpen,
} from "@/lib/followups/dates";
import { getProfile } from "@/lib/auth/profiles";
import { logAuditEvent } from "@/lib/security/audit";
import { normalizeIsraeliPhone } from "@/lib/auth/phone";
import { normalizeReferral } from "@/lib/landing/referral";
import {
  REGISTRATION_SELECT_SAFE,
  REGISTRATION_SELECT_WITH_NOTES,
  clampNotes,
  csvHeaders,
  profileCanExportRegistrants,
  profileCanExportSensitiveNotes,
  viewerCanSeeSensitiveNotes,
} from "@/lib/security/sensitive-notes";

/**
 * GET /api/landings/[id]/registrations
 * POST /api/landings/[id]/registrations  { fullName, phone, email?, birthYear?, referral?, notes? }  (a guide adds a registrant by hand)
 * PATCH /api/landings/[id]/registrations  { id, instructor_notes? } | { id, cancel: true, cancellation_reason }
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const url = new URL(req.url);
  const format = url.searchParams.get("format");
  const includeNotes = url.searchParams.get("include") === "notes";
  const includeCsvNotes = url.searchParams.get("notes") === "1";

  if (!isSupabaseDbEnabled()) {
    return Response.json(
      { success: false, error: "Registrations require Supabase to be enabled." },
      { status: 503 }
    );
  }

  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const access = await requireLandingAccess(user, id);
  if ("error" in access) return access.error;

  const profile = await getProfile(user.id);
  const canNotes = await viewerCanSeeSensitiveNotes(
    user,
    id,
    access.landing.owner_id
  );
  const wantNotes = (includeNotes || (format === "csv" && includeCsvNotes)) && canNotes;

  const select = wantNotes ? REGISTRATION_SELECT_WITH_NOTES : REGISTRATION_SELECT_SAFE;

  let data: RegistrationRow[] | null = null;
  let errorMessage: string | null = null;
  try {
    const scoped = await getSupabaseServer();
    const result = await scoped
      .from("registrations")
      .select(select)
      .eq("landing_id", id)
      .order("created_at", { ascending: false });
    if (result.error) {
      errorMessage = result.error.message;
    } else {
      data = (result.data ?? []) as unknown as RegistrationRow[];
    }
  } catch (err) {
    errorMessage = err instanceof Error ? err.message : "query failed";
  }

  if (errorMessage || !data) {
    const admin = getSupabaseAdmin();
    const fallback = await admin
      .from("registrations")
      .select(select)
      .eq("landing_id", id)
      .order("created_at", { ascending: false });
    if (fallback.error) {
      return Response.json(
        { success: false, error: fallback.error.message },
        { status: 500 }
      );
    }
    data = (fallback.data ?? []) as unknown as RegistrationRow[];
  }

  const rows = data ?? [];

  if (format === "csv") {
    if (!profileCanExportRegistrants(profile)) {
      logAuditEvent({
        actorId: user.id,
        action: "export_csv",
        resourceType: "landing",
        resourceId: id,
        result: "denied",
        req,
      });
      return Response.json({ success: false, error: "Forbidden" }, { status: 403 });
    }
    const withNotes = includeCsvNotes && profileCanExportSensitiveNotes(profile);
    logAuditEvent({
      actorId: user.id,
      action: "export_csv",
      resourceType: "landing",
      resourceId: id,
      metadata: { includeNotes: withNotes, count: rows.length },
      req,
    });
    const { data: landingRow } = await getSupabaseAdmin()
      .from("landings")
      .select("form")
      .eq("id", id)
      .maybeSingle();
    const questions = cleanQuestions((landingRow?.form as { customQuestions?: unknown } | null)?.customQuestions);
    const withAnswers = await canSeeInterviewAnswers(user, id, access.landing.owner_id);
    // what happened after the activity; before the database update there is no such column
    const { data: outcomes } = await getSupabaseAdmin().from("registrations").select("id, followup_outcomes").eq("landing_id", id);
    const after = new Map((outcomes ?? []).map((r) => [r.id as string, ((r.followup_outcomes as string[] | null) ?? []).join(", ")]));
    const interview = interviewColumns(await loadInterviewExport(id), withAnswers);
    const own = await ownQuestionColumns(id, withAnswers);
    const csv = toCsv(rows, withNotes, questions, {
      header: [...interview.header, ...([...after.values()].some(Boolean) ? ["המשך אחרי הסיום"] : []), ...own.header],
      row: (regId) => [...interview.row(regId), ...([...after.values()].some(Boolean) ? [after.get(regId) ?? ""] : []), ...own.row(regId)],
    });
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="registrations-${id}.csv"`,
        "Cache-Control": "private, no-store",
      },
    });
  }

  logAuditEvent({
    actorId: user.id,
    action: wantNotes ? "view_notes" : "view_registrants",
    resourceType: "landing",
    resourceId: id,
    metadata: { count: rows.length },
    req,
  });

  const dues = computeFollowupDueDates(
    access.landing.start_date,
    access.landing.end_date
  );
  const windows = {
    form1: isFormWindowOpen(dues.form1),
    form2: isFormWindowOpen(dues.form2),
    form3: isFormWindowOpen(dues.form3),
  };

  const admin = getSupabaseAdmin();
  const { data: attachments } = await admin
    .from("registration_attachments")
    .select(
      "id, registration_id, landing_id, file_name, mime_type, size_bytes, created_at, created_by"
    )
    .eq("landing_id", id);

  return Response.json({
    success: true,
    items: rows,
    attachments: attachments ?? [],
    canViewNotes: canNotes,
    canExportNotes: profileCanExportSensitiveNotes(profile),
    windows,
    dueDates: {
      form1: dues.form1?.toISOString().slice(0, 10) ?? null,
      form2: dues.form2?.toISOString().slice(0, 10) ?? null,
      form3: dues.form3?.toISOString().slice(0, 10) ?? null,
    },
    landing: {
      id: access.landing.id,
      title: access.landing.course?.title ?? "",
      start_date: access.landing.start_date,
      end_date: access.landing.end_date,
      bannerThumbUrl: access.landing.assets?.bannerThumbUrl,
      bannerFullUrl: access.landing.assets?.bannerFullUrl,
    },
  });
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  if (!isSupabaseDbEnabled()) {
    return Response.json(
      { success: false, error: "Registrations require Supabase to be enabled." },
      { status: 503 }
    );
  }

  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const access = await requireLandingAccess(user, id);
  if ("error" in access) return access.error;

  let body: {
    id?: string;
    instructor_notes?: string | null;
    cancel?: boolean;
    cancellation_reason?: string;
  };
  try {
    body = await req.json();
  } catch {
    return Response.json({ success: false, error: "Invalid JSON" }, { status: 400 });
  }

  if (!body.id || typeof body.id !== "string") {
    return Response.json({ success: false, error: "id required" }, { status: 400 });
  }

  const admin = getSupabaseAdmin();
  const { data: existing, error: findError } = await admin
    .from("registrations")
    .select("id, cancelled_at")
    .eq("id", body.id)
    .eq("landing_id", id)
    .maybeSingle();

  if (findError || !existing) {
    return Response.json({ success: false, error: "Not found" }, { status: 404 });
  }

  const notesSelect = (await viewerCanSeeSensitiveNotes(
    user,
    id,
    access.landing.owner_id
  ))
    ? REGISTRATION_SELECT_WITH_NOTES
    : REGISTRATION_SELECT_SAFE;

  if (body.cancel) {
    const reason =
      typeof body.cancellation_reason === "string"
        ? body.cancellation_reason.trim()
        : "";
    if (!reason) {
      return Response.json(
        { success: false, error: "cancellation_reason is required" },
        { status: 400 }
      );
    }
    const { data, error } = await admin
      .from("registrations")
      .update({
        cancelled_at: new Date().toISOString(),
        cancellation_reason: reason,
        instructor_notes: clampNotes(reason),
      })
      .eq("id", body.id)
      .eq("landing_id", id)
      .select(notesSelect)
      .single();

    if (error) {
      return Response.json({ success: false, error: error.message }, { status: 500 });
    }
    logAuditEvent({
      actorId: user.id,
      action: "update_notes",
      resourceType: "registration",
      resourceId: body.id,
      metadata: { cancel: true, landingId: id },
      req,
    });
    // the registration is cancelled either way; a calendar problem must not fail the request
    await releaseInterviewOfCancelled(id, body.id).catch((e) => console.error("interview release failed:", e));
    return Response.json({ success: true, item: data });
  }

  if (body.instructor_notes !== undefined) {
    if (!(await viewerCanSeeSensitiveNotes(user, id, access.landing.owner_id))) {
      return Response.json({ success: false, error: "Forbidden" }, { status: 403 });
    }
    if (existing.cancelled_at) {
      return Response.json(
        { success: false, error: "Cannot edit cancelled registration notes this way" },
        { status: 400 }
      );
    }
    const notes = clampNotes(body.instructor_notes);
    const { data, error } = await admin
      .from("registrations")
      .update({ instructor_notes: notes })
      .eq("id", body.id)
      .eq("landing_id", id)
      .select(REGISTRATION_SELECT_WITH_NOTES)
      .single();

    if (error) {
      return Response.json({ success: false, error: error.message }, { status: 500 });
    }
    logAuditEvent({
      actorId: user.id,
      action: "update_notes",
      resourceType: "registration",
      resourceId: body.id,
      metadata: { landingId: id },
      req,
    });
    return Response.json({ success: true, item: data });
  }

  return Response.json({ success: false, error: "Nothing to update" }, { status: 400 });
}

const CSV_LABELS: Record<string, string> = {
  created_at: "נרשם בתאריך",
  full_name: "שם מלא",
  phone: "טלפון",
  email: "אימייל",
  referral: "איך הגיע",
  notes: "הערות",
  cancelled_at: "בוטל בתאריך",
  cancellation_reason: "סיבת ביטול",
  acceptance_status: "קבלה",
  completion_status: "סיום",
  placement_status: "השמה",
  placement_where: "מקום ההשמה",
  birth_year: "שנת לידה",
  marketing_opt_in: "אישור דיוור",
  instructor_notes: "הערות מדריך",
  form1_notes: "הערות טופס קבלה",
  form2_notes: "הערות טופס סיום",
  form3_feedback: "משוב",
  form3_notes: "הערות טופס השמה",
};

const CSV_VALUES: Record<string, string> = {
  accepted: "התקבל",
  rejected: "לא התקבל",
  completed: "סיים",
  dropped: "נשר",
};

function csvValue(value: string | null | undefined): string {
  return value ? CSV_VALUES[value] ?? value : "";
}

function israelDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("sv-SE", { timeZone: "Asia/Jerusalem" }).slice(0, 16);
}

function toCsv(
  rows: RegistrationRow[],
  includeNotes: boolean,
  questions: CustomQuestion[],
  interview: ReturnType<typeof interviewColumns>
): string {
  // the activity's own questions get a column each, right after "notes"
  const header = csvHeaders(includeNotes);
  header.splice(header.indexOf("notes") + 1, 0, ...questions.map((q) => csvEscape(q.label)));
  const lines = [[...header.map((h) => CSV_LABELS[h] ?? h), ...interview.header.map(csvEscape)].join(",")];
  for (const row of rows) {
    const { byId, rest } = splitAnswers(questions, row.notes);
    const values: string[] = [
      israelDateTime(row.created_at),
      csvEscape(row.full_name),
      csvEscape(sheetPhone(row.phone)),
      csvEscape(row.email ?? ""),
      csvEscape(row.referral ?? ""),
      csvEscape(questions.length ? rest : (row.notes ?? "")),
      ...questions.map((q) => csvEscape(byId[q.id] ?? "")),
      csvEscape(row.cancelled_at ? israelDateTime(row.cancelled_at) : ""),
      csvEscape(row.cancellation_reason ?? ""),
      csvEscape(csvValue(row.acceptance_status)),
      csvEscape(csvValue(row.completion_status)),
      row.placement_status === null || row.placement_status === undefined
        ? ""
        : row.placement_status
          ? "כן"
          : "לא",
      csvEscape(row.placement_where ?? ""),
      row.birth_year != null ? String(row.birth_year) : "",
      row.marketing_opt_in ? "כן" : "לא",
    ];
    if (includeNotes) {
      values.push(
        csvEscape(row.instructor_notes ?? ""),
        csvEscape(row.form1_notes ?? ""),
        csvEscape(row.form2_notes ?? ""),
        csvEscape(row.form3_feedback ?? ""),
        csvEscape(row.form3_notes ?? "")
      );
    }
    values.push(...interview.row(row.id).map(csvEscape));
    lines.push(values.join(","));
  }
  return "\uFEFF" + lines.join("\n");
}

const MANUAL_EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/;

/**
 * A guide (owner, co-guide or admin) adds a registrant by hand: someone who joined by phone or
 * after registration through the site closed. The same person is not added twice (same phone).
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  if (!isSupabaseDbEnabled()) {
    return Response.json(
      { success: false, error: "Registrations require Supabase to be enabled." },
      { status: 503 }
    );
  }
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }
  const access = await requireLandingAccess(user, id);
  if ("error" in access) return access.error;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ success: false, error: "Invalid JSON" }, { status: 400 });
  }

  const str = (v: unknown, max: number) =>
    typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "";
  const fullName = str(body.fullName, 120);
  const rawPhone = str(body.phone, 40);
  const email = str(body.email, 254).toLowerCase();
  const referral = str(body.referral, 80);
  const notes = typeof body.notes === "string" ? body.notes.trim().slice(0, 1000) : "";

  if (!fullName) {
    return Response.json({ success: false, error: "חסר שם מלא" }, { status: 400 });
  }
  const phone = normalizeIsraeliPhone(rawPhone) || (/^[+\d][\d\s().-]{6,}$/.test(rawPhone) ? rawPhone : "");
  if (!phone) {
    return Response.json({ success: false, error: "מספר טלפון לא תקין" }, { status: 400 });
  }
  if (email && !MANUAL_EMAIL.test(email)) {
    return Response.json({ success: false, error: "כתובת מייל לא תקינה" }, { status: 400 });
  }
  let birthYear: number | null = null;
  const rawYear = str(body.birthYear, 4);
  if (rawYear) {
    const year = Number(rawYear);
    const nowYear = new Date().getUTCFullYear();
    if (!Number.isInteger(year) || year < nowYear - 100 || year > nowYear) {
      return Response.json({ success: false, error: "שנת לידה לא תקינה" }, { status: 400 });
    }
    birthYear = year;
  }

  const admin = getSupabaseAdmin();
  const { data: dup } = await admin
    .from("registrations")
    .select("id")
    .eq("landing_id", id)
    .eq("phone", phone)
    .is("cancelled_at", null)
    .limit(1);
  if (dup && dup.length > 0) {
    return Response.json({ success: false, error: "נרשם עם הטלפון הזה כבר קיים ברשימה" }, { status: 409 });
  }

  const { data, error } = await admin
    .from("registrations")
    .insert({
      landing_id: id,
      full_name: fullName,
      phone,
      email: email || null,
      referral: referral ? normalizeReferral(referral) : null,
      notes: notes || null,
      birth_year: birthYear,
      user_id: null,
      marketing_opt_in: false,
    })
    .select("id")
    .single();
  if (error) {
    console.error("Manual registration insert failed:", error.message);
    return Response.json({ success: false, error: "ההוספה נכשלה" }, { status: 500 });
  }

  logAuditEvent({
    actorId: user.id,
    action: "register",
    resourceType: "landing",
    resourceId: id,
    metadata: { manual: true },
    req,
  });
  return Response.json({ success: true, id: data?.id });
}
