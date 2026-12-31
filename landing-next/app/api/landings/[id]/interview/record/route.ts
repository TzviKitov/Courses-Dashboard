import { authorizeInterviews } from "@/lib/landings/interview-auth";
import { cleanInterviewAnswers } from "@/lib/landings/interview-answers";

export const dynamic = "force-dynamic";

/** What the guide types during one person's interview. Saved as they type. */
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await authorizeInterviews(id);
  if ("error" in auth) return auth.error;
  if (!auth.canSeeAnswers) return Response.json({ success: false, error: "אין הרשאה לתשובות הראיון" }, { status: 403 });
  const body = (await req.json().catch(() => ({}))) as { registrationId?: unknown; answers?: unknown; key?: unknown; value?: unknown; base?: unknown; force?: unknown };
  if (typeof body.registrationId !== "string") return Response.json({ success: false, error: "Missing registrationId" }, { status: 400 });
  const { data: reg } = await auth.admin.from("registrations").select("id").eq("id", body.registrationId).eq("landing_id", id).maybeSingle();
  if (!reg) return Response.json({ success: false, error: "Not found" }, { status: 404 });
  let answers = cleanInterviewAnswers(body.answers);
  // one box: compared with what that guide saw, and merged into what is stored now
  if (typeof body.key === "string") {
    const { data: stored, error: readError } = await auth.admin.from("interview_records").select("answers").eq("registration_id", body.registrationId).maybeSingle();
    if (readError) return Response.json({ success: false, error: readError.message }, { status: 500 });
    const all = cleanInterviewAnswers(stored?.answers);
    const current = all[body.key] ?? "";
    const value = typeof body.value === "string" ? body.value : "";
    const base = typeof body.base === "string" ? body.base : "";
    if (body.force !== true && current !== base && current !== value) return Response.json({ success: false, current }, { status: 409 });
    answers = cleanInterviewAnswers({ ...all, [body.key]: value });
  }
  const { error } = await auth.admin.from("interview_records").upsert(
    {
      registration_id: body.registrationId,
      landing_id: id,
      answers,
      updated_by: auth.user.id,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "registration_id" }
  );
  if (error) return Response.json({ success: false, error: error.message }, { status: 500 });
  return Response.json({ success: true });
}
