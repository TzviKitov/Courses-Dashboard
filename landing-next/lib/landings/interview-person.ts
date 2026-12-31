import { isAdmin } from "@/lib/auth/admin";
import { getProfile } from "@/lib/auth/profiles";
import { cleanQuestions, splitAnswers } from "@/lib/landings/custom-questions";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import type { User } from "@supabase/supabase-js";

/** What the interview card shows about a registrant besides the interview itself. */

export interface PersonRow {
  id: string;
  full_name: string;
  phone: string;
  user_id?: string | null;
  notes?: string | null;
  birth_year?: number | null;
  referral?: string | null;
}

export interface Detail {
  label: string;
  value: string;
}

/** What they wrote when they registered. */
export function registrationDetails(form: unknown, row: PersonRow): Detail[] {
  const questions = cleanQuestions((form as { customQuestions?: unknown } | null)?.customQuestions);
  const { byId, rest } = splitAnswers(questions, row.notes);
  const free = rest.split("\n").filter((l) => l && !l.startsWith("ראיון: ")).join("\n");
  return [
    { label: "שנת לידה", value: row.birth_year ? String(row.birth_year) : "" },
    { label: "איך הגיעו אלינו", value: row.referral ?? "" },
    ...questions.map((q) => ({ label: q.label, value: byId[q.id] ?? "" })),
    { label: "עוד מההרשמה", value: free },
  ].filter((d) => d.value);
}

/** The same phone written the ways registrations store it. */
export function phoneVariants(phone: string): string[] {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (digits.length < 9) return phone ? [phone] : [];
  const tail = digits.slice(-9);
  return [...new Set([phone, `0${tail}`, `+972${tail}`, `972${tail}`, `0${tail.slice(0, 2)}-${tail.slice(2)}`])];
}

/** A phone can belong to a whole family, so the name has to match too. */
export function samePerson(a: PersonRow, b: PersonRow): boolean {
  if (a.user_id && a.user_id === b.user_id && a.full_name.trim() === b.full_name.trim()) return true;
  return a.full_name.trim() === b.full_name.trim() && phoneVariants(a.phone).some((v) => phoneVariants(b.phone).includes(v));
}

/**
 * Earlier registrations of the same people in other activities: the activity and how it went,
 * never anyone's notes. As on the learner page, activities of other guides show only to an
 * admin or with the see-all-learners permission.
 */
export async function learnerHistory(user: User, landingId: string, people: PersonRow[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  const phones = [...new Set(people.flatMap((p) => phoneVariants(p.phone)))];
  if (phones.length === 0) return out;
  const admin = getSupabaseAdmin();
  const { data } = await admin
    .from("registrations")
    .select("landing_id, full_name, phone, user_id, created_at, acceptance_status, completion_status, placement_status, placement_where")
    .in("phone", phones)
    .neq("landing_id", landingId)
    .is("cancelled_at", null)
    .order("created_at", { ascending: false })
    .limit(500);
  let rows = data ?? [];
  if (rows.length && !isAdmin(user) && !(await getProfile(user.id))?.can_view_all_learners) {
    const [{ data: owned }, { data: co }] = await Promise.all([
      admin.from("landings").select("id").eq("owner_id", user.id),
      admin.from("landing_instructors").select("landing_id").eq("user_id", user.id),
    ]);
    const mine = new Set([...(owned ?? []).map((r) => r.id as string), ...(co ?? []).map((r) => r.landing_id as string)]);
    rows = rows.filter((r) => mine.has(r.landing_id as string));
  }
  if (!rows.length) return out;
  const { data: landings } = await admin.from("landings").select("id, course").in("id", [...new Set(rows.map((r) => r.landing_id as string))]);
  const titles = new Map((landings ?? []).map((l) => [l.id as string, (l.course as { title?: string } | null)?.title ?? (l.id as string)]));
  for (const person of people) {
    const lines = rows
      .filter((r) => samePerson(person, r as unknown as PersonRow))
      .map((r) =>
        [
          `${titles.get(r.landing_id as string) ?? r.landing_id} (${new Date(r.created_at as string).getFullYear()})`,
          r.acceptance_status === "accepted" ? "התקבל/ה" : r.acceptance_status === "rejected" ? "לא התקבל/ה" : "נרשם/ה",
          r.completion_status === "completed" ? "סיים/ה" : r.completion_status === "dropped" ? "נשר/ה" : "",
          r.placement_status === true ? `בהשמה${r.placement_where ? `: ${r.placement_where}` : ""}` : "",
        ]
          .filter(Boolean)
          .join(" · ")
      );
    if (lines.length) out.set(person.id, lines);
  }
  return out;
}
