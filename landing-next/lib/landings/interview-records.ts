import { getSupabaseAdmin } from "@/lib/supabase/server";

/** Keep the "ראיון: …" line of the registration notes (shown in the list and the CSV) up to date. */
export function withInterviewLine(notes: string | null | undefined, line: string): string {
  const rest = (notes ?? "").split("\n").filter((l) => !l.startsWith("ראיון: "));
  const own = rest.join("\n").trim();
  const sep = rest.indexOf("---");
  if (sep === -1) return [own, line].filter(Boolean).join("\n");
  // the answers to the form's questions stay under the divider
  rest.splice(sep + 1, 0, line);
  return rest.join("\n").trim();
}

export async function setInterviewLine(registrationId: string, line: string): Promise<void> {
  const admin = getSupabaseAdmin();
  const { data } = await admin.from("registrations").select("notes").eq("id", registrationId).maybeSingle();
  if (!data) return;
  await admin.from("registrations").update({ notes: withInterviewLine(data.notes as string | null, line) }).eq("id", registrationId);
}
