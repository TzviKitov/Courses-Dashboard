import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DashboardShell } from "@/components/dashboard";
import { AdminSubNav } from "@/components/dashboard/AdminSubNav";
import { assertPageAccess } from "@/lib/auth/guards";
import { isAdmin } from "@/lib/auth/admin";
import { dueMissing, participantsByLanding } from "@/lib/followups/missing";
import { AREA_KINDS, AREA_KIND_LABEL, STAGES, STAGE_LABEL, areaKind, type AreaKind, type Stage } from "@/lib/followups/model";
import { assertSameOrgForLanding } from "@/lib/security/org-scope";
import { getServerBaseUrlFromEnv } from "@/lib/server-base-url";
import { getSupabaseAdmin, isSupabaseDbEnabled } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/supabase/ssr";

export const dynamic = "force-dynamic";
export const metadata = { title: "מה לא הושלם" };

const NONE = "לא שויך";
const strong = { color: "var(--brand-text)" };
const muted = { color: "var(--brand-text-muted)" };

/** wa.me wants the country code and digits only. */
const whatsapp = (phone: string, text: string) => {
  const digits = phone.replace(/\D/g, "").replace(/^0/, "972");
  return digits.length >= 11 ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}` : null;
};

/**
 * For managers: which activities still miss acceptance, completion or follow-up, grouped by
 * area, domain or department ("מאיפה בקידום"), so nobody has to assign activities to managers.
 */
export default async function MissingFollowupsPage({ searchParams }: { searchParams: Promise<{ by?: string; g?: string; stage?: string }> }) {
  const query = await searchParams;
  if (!isSupabaseDbEnabled()) notFound();
  await assertPageAccess((await headers()).get("x-pathname") ?? "/dashboard/admin/followups");
  const user = await getCurrentUser();
  if (!user || !isAdmin(user)) notFound();

  const by: AreaKind = AREA_KINDS.includes(query.by as AreaKind) ? (query.by as AreaKind) : "area";
  const { data: landings } = await getSupabaseAdmin()
    .from("landings")
    .select("id, course, start_date, end_date, organization_id")
    .not("start_date", "is", null)
    .order("start_date", { ascending: false })
    .limit(1000);

  const orgs = new Map<string, boolean>();
  const mine = [];
  for (const l of landings ?? []) {
    const key = String(l.organization_id ?? "");
    if (!orgs.has(key)) orgs.set(key, await assertSameOrgForLanding(user, l.organization_id as string | null));
    if (orgs.get(key)) mine.push(l);
  }
  const people = await participantsByLanding(mine.map((l) => l.id as string));

  const items = mine.flatMap((l) => {
    const course = (l.course ?? {}) as Record<string, unknown>;
    const areas = (Array.isArray(course.programAreas) ? (course.programAreas as string[]) : []).filter((a) => areaKind(a) === by);
    return dueMissing(l.start_date as string, l.end_date as string | null, people.get(l.id as string) ?? [], new Date(), course.courseType as string | undefined).map((m) => ({
      ...m,
      id: l.id as string,
      title: String(course.title ?? l.id),
      provider: String(course.organization ?? ""),
      contact: String(course.instructorName ?? ""),
      phone: String(course.contactPhone ?? ""),
      groups: areas.length ? areas : [NONE],
    }));
  });

  const groups = [...new Set(items.flatMap((i) => i.groups))].sort((a, b) => Number(a === NONE) - Number(b === NONE) || a.localeCompare(b, "he"));
  const total = (group: string, stage: Stage) => items.filter((i) => i.stage === stage && i.groups.includes(group)).reduce((n, i) => n + i.count, 0);
  const group = query.g && groups.includes(query.g) ? query.g : null;
  const stage = STAGES.includes(query.stage as Stage) ? (query.stage as Stage) : null;
  const shown = items.filter((i) => (!group || i.groups.includes(group)) && (!stage || i.stage === stage)).sort((a, b) => b.count - a.count);
  const link = (params: Record<string, string>) => `/dashboard/admin/followups?${new URLSearchParams({ by, ...params })}`;
  const origin = getServerBaseUrlFromEnv() || "";

  return (
    <DashboardShell title="מה לא הושלם" subtitle="מספר המשתתפים שחסר עליהם מידע, בשלבים שהגיע זמנם.">
      <AdminSubNav />
      <div className="max-w-3xl space-y-5">
        <div className="flex gap-1 rounded-xl p-1" style={{ background: "var(--brand-accent-soft)" }}>
          {AREA_KINDS.map((k) => (
            <Link
              key={k}
              href={`/dashboard/admin/followups?by=${k}`}
              aria-current={k === by ? "page" : undefined}
              className="flex min-h-11 flex-1 items-center justify-center rounded-lg text-sm font-bold"
              style={k === by ? { background: "#fff", color: "#2B2418" } : strong}
            >
              לפי {AREA_KIND_LABEL[k]}
            </Link>
          ))}
        </div>

        {items.length === 0 ? (
          <p className="text-sm" style={muted}>הכול מולא. אין חוסרים כרגע.</p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border" style={{ borderColor: "var(--brand-border)", background: "var(--brand-surface)" }}>
            <table className="w-full text-sm">
              <thead style={{ background: "var(--brand-accent-soft)" }}>
                <tr>
                  <th className="p-2 text-right">{AREA_KIND_LABEL[by]}</th>
                  {STAGES.map((s) => <th key={s} className="p-2 text-xs">{STAGE_LABEL[s]}</th>)}
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => (
                  <tr key={g} className="border-t" style={{ borderColor: "var(--brand-border)" }}>
                    <td className="p-2 font-bold">{g}</td>
                    {STAGES.map((s) => {
                      const n = total(g, s);
                      return (
                        <td key={s} className="text-center" style={{ background: n === 0 ? "#DCEFD9" : n < 3 ? "#F6D58A" : "#F4B6A2", color: "#2B2418" }}>
                          {n === 0 ? <span className="block p-3">✓</span> : <Link href={link({ g, stage: s })} className="block p-3 font-bold underline">{n}</Link>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {shown.length > 0 && (
          <div className="space-y-3">
            <h2 className="font-bold" style={strong}>
              {[group, stage && STAGE_LABEL[stage]].filter(Boolean).join(" · ") || "כל המענים"}
              {(group || stage) && <> · <Link className="underline text-sm" href={link({})}>הצגת הכול</Link></>}
            </h2>
            {shown.map((i) => {
              const href = `/dashboard/my/${i.id}/followup?tab=${i.stage}`;
              const wa = whatsapp(i.phone, `היי ${i.contact}, ב"${i.title}" חסר מילוי ${STAGE_LABEL[i.stage]} ל-${i.count} משתתפים. ${origin}${href}`);
              return (
                <div key={`${i.id}-${i.stage}`} className="rounded-2xl border p-4 space-y-2" style={{ background: "var(--brand-surface)", borderColor: "var(--brand-border)" }}>
                  <div className="font-bold" style={strong}>{i.title} · {STAGE_LABEL[i.stage]}: {i.count}</div>
                  <div className="text-sm" style={muted}>
                    {[i.provider && `ספק: ${i.provider}`, i.contact].filter(Boolean).join(" · ")} {i.phone && <bdi>{i.phone}</bdi>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {wa && <a className="av-btn av-btn-primary" href={wa} target="_blank" rel="noreferrer">תזכורת בוואטסאפ</a>}
                    <Link className="av-btn av-btn-ghost" href={href}>לפתוח</Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </DashboardShell>
  );
}
