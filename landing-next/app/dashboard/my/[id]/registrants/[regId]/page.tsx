import { localPhone } from "@/lib/auth/phone";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DashboardShell } from "@/components/dashboard";
import { CourseEditTabs } from "@/components/dashboard/CourseEditTabs";
import { assertPageAccess } from "@/lib/auth/guards";
import { userCanManageLanding } from "@/lib/auth/admin";
import { answerText, followText, questionsFor, type QuestionStage } from "@/lib/followups/model";
import { loadFollowup } from "@/lib/followups/store";
import { cleanQuestions } from "@/lib/landings/custom-questions";
import { NOTES_KEY } from "@/lib/landings/interview-answers";
import { canSeeInterviewAnswers } from "@/lib/landings/interview-auth";
import { learnerHistory, registrationDetails, type PersonRow } from "@/lib/landings/interview-person";
import { formatSlot } from "@/lib/landings/interview-time";
import { viewerCanSeeSensitiveNotes } from "@/lib/security/sensitive-notes";
import { getSupabaseAdmin, isSupabaseDbEnabled } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/supabase/ssr";

export const dynamic = "force-dynamic";

const muted = { color: "var(--brand-text-muted)" };
const strong = { color: "var(--brand-text)" };

function Stage({ title, chip, href, rows }: { title: string; chip?: string; href?: string; rows: { label: string; value: string }[] }) {
  const filled = rows.filter((r) => r.value);
  return (
    <section className="rounded-2xl border p-4 space-y-2" style={{ background: "var(--brand-surface)", borderColor: "var(--brand-border)" }}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-bold" style={strong}>{title}</h3>
        {chip && <span className="rounded-full px-2.5 py-0.5 text-xs font-bold" style={{ background: "#EEE6CF", color: "#5A4E33" }}>{chip}</span>}
      </div>
      {filled.length === 0 && <p className="text-sm" style={muted}>עוד לא מולא.</p>}
      {filled.map((r) => (
        <div key={r.label} className="text-sm">
          <div style={muted}>{r.label}</div>
          <div className="whitespace-pre-line" style={strong}>{r.value}</div>
        </div>
      ))}
      {href && <Link href={href} className="av-btn av-btn-ghost">עריכה</Link>}
    </section>
  );
}

/** Everything known about one participant, from every stage, on one page. */
export default async function ParticipantPage({ params }: { params: Promise<{ id: string; regId: string }> }) {
  const { id, regId } = await params;
  if (!isSupabaseDbEnabled()) notFound();
  await assertPageAccess((await headers()).get("x-pathname") ?? `/dashboard/my/${id}/registrants/${regId}`);
  const user = await getCurrentUser();
  if (!user) return null;

  const admin = getSupabaseAdmin();
  const { data: landing } = await admin.from("landings").select("id, owner_id, course, form").eq("id", id).maybeSingle();
  if (!landing || !(await userCanManageLanding(user, id, landing.owner_id))) notFound();

  const [{ data: reg }, state, slotRes, recordRes, settingsRes, canNotes, canInterview] = await Promise.all([
    admin.from("registrations").select("*").eq("id", regId).eq("landing_id", id).maybeSingle(),
    loadFollowup(user, id),
    admin.from("interview_slots").select("*").eq("landing_id", id).eq("registration_id", regId).maybeSingle(),
    admin.from("interview_records").select("answers, unavailable, unavailable_note").eq("registration_id", regId).maybeSingle(),
    admin.from("interview_settings").select("questions").eq("landing_id", id).maybeSingle(),
    viewerCanSeeSensitiveNotes(user, id, landing.owner_id),
    canSeeInterviewAnswers(user, id, landing.owner_id),
  ]);
  if (!reg) notFound();

  const row = reg as PersonRow & { email: string | null; created_at: string; cancelled_at: string | null; cancellation_reason: string | null; instructor_notes: string | null };
  const p = state.people.find((x) => x.id === regId);
  const history = (await learnerHistory(user, id, [row])).get(regId) ?? [];
  const answers = (recordRes.data?.answers ?? {}) as Record<string, string>;
  const slot = slotRes.data as { starts_at: string; approved_at?: string | null } | null;
  const edit = (tab: string) => (p ? `/dashboard/my/${id}/followup?tab=${tab}&reg=${regId}` : undefined);
  const acceptance = p?.acceptance_status === "accepted" ? "התקבל/ה" : p?.acceptance_status === "rejected" ? "לא התקבל/ה" : "";
  const completion = p?.completion_status === "completed" ? "סיים/ה" : p?.completion_status === "dropped" ? "נשר/ה" : "";
  const asked = (stage: QuestionStage) =>
    questionsFor(state.questions, stage, regId).map((q) => ({ label: q.label, value: answerText(p?.answers?.[q.id] ?? "") }));
  const title = (landing.course as { title?: string })?.title ?? "";

  return (
    <DashboardShell title={row.full_name}>
      <CourseEditTabs landingId={id} active="registrants" />
      <div className="max-w-2xl space-y-4">
        <Link href={`/dashboard/my/${id}/registrants`} className="av-btn av-btn-ghost">→ לרשימת הנרשמים</Link>
        <p className="text-sm" style={muted}>
          {title} · <a className="underline" href={`tel:${row.phone}`}><bdi>{localPhone(row.phone)}</bdi></a>
          {row.email ? <> · <bdi>{row.email}</bdi></> : null}
        </p>
        {row.cancelled_at && <p role="status" className="text-sm font-semibold" style={{ color: "#A33A1F" }}>ההרשמה בוטלה: {row.cancellation_reason}</p>}

        <Stage
          title="הרשמה"
          chip={new Date(row.created_at).toLocaleDateString("he-IL")}
          rows={[
            ...registrationDetails(landing.form, row),
            { label: "הערות מדריך", value: canNotes ? (row.instructor_notes ?? "") : "" },
          ]}
        />
        {(slot || recordRes.data) && (
          <Stage
            title="ראיון"
            chip={slot ? `${formatSlot(slot.starts_at)}${slot.approved_at ? "" : " (לאישור)"}` : recordRes.data?.unavailable ? "אף מועד לא מתאים" : undefined}
            href={canInterview ? `/dashboard/my/${id}/interviews?reg=${regId}` : undefined}
            rows={[
              { label: "הערת זמינות", value: (recordRes.data?.unavailable_note as string | null) ?? "" },
              ...(canInterview
                ? [
                    ...cleanQuestions(settingsRes.data?.questions).map((q) => ({ label: q.label, value: answers[q.id] ?? "" })),
                    { label: "הערות מהראיון", value: answers[NOTES_KEY] ?? "" },
                  ]
                : []),
            ]}
          />
        )}
        <Stage title="קבלה" chip={acceptance} href={edit("accept")} rows={[{ label: "החלטה", value: acceptance }, { label: "הערה", value: p?.form1_notes ?? "" }]} />
        <Stage title="סיום" chip={completion} href={edit("finish")} rows={[{ label: "מצב", value: completion }, { label: "הערה", value: p?.form2_notes ?? "" }, ...asked("finish")]} />
        <Stage
          title="השמה / מעקב"
          chip={p ? followText(p) : ""}
          href={edit("follow")}
          rows={[
            { label: "מה קורה היום", value: p ? followText(p) : "" },
            { label: "פירוט", value: p?.followup_outcomes?.length ? (p.placement_where ?? "") : "" },
            ...asked("follow"),
            { label: "עדכון אחרון", value: p?.updatedBy ?? "" },
          ]}
        />
        {history.length > 0 && <Stage title="מענים קודמים" rows={history.map((value, i) => ({ label: `${i + 1}.`, value }))} />}
      </div>
    </DashboardShell>
  );
}
