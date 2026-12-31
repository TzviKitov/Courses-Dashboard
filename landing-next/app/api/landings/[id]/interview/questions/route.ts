import { authorizeInterviews } from "@/lib/landings/interview-auth";
import { cleanQuestions, unusableQuestionMessage } from "@/lib/landings/custom-questions";

export const dynamic = "force-dynamic";

/** The guide's own list of questions to ask in every interview of this activity. */
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await authorizeInterviews(id);
  if ("error" in auth) return auth.error;
  const body = (await req.json().catch(() => ({}))) as { questions?: unknown };
  const problem = unusableQuestionMessage(body.questions);
  if (problem) return Response.json({ success: false, error: problem }, { status: 400 });
  const questions = cleanQuestions(body.questions);
  const { error } = await auth.admin
    .from("interview_settings")
    .upsert({ landing_id: id, questions, updated_at: new Date().toISOString() }, { onConflict: "landing_id" });
  if (error) return Response.json({ success: false, error: error.message }, { status: 500 });
  return Response.json({ success: true, questions });
}
