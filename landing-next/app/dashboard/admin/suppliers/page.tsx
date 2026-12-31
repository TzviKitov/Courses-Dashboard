import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DashboardShell } from "@/components/dashboard";
import { AdminSubNav } from "@/components/dashboard/AdminSubNav";
import { assertPageAccess } from "@/lib/auth/guards";
import { isAdmin } from "@/lib/auth/admin";
import { AREA_KINDS, AREA_KIND_LABEL, areasOfKind, cleanSuppliers } from "@/lib/followups/model";
import { summarizeSuppliers, type SupplierSource } from "@/lib/followups/supplier-list";
import { assertSameOrgForLanding } from "@/lib/security/org-scope";
import { getSupabaseAdmin, isSupabaseDbEnabled } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/supabase/ssr";
import { SECTOR_OPTIONS } from "@/types/course";

export const dynamic = "force-dynamic";
export const metadata = { title: "ספקים" };

const strong = { color: "var(--brand-text)" };
const muted = { color: "var(--brand-text-muted)" };
const card = { background: "var(--brand-surface)", borderColor: "var(--brand-border)" };

/** For managers: the outside suppliers the guides wrote about, rated, and where they worked. */
export default async function SuppliersPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const query = await searchParams;
  if (!isSupabaseDbEnabled()) notFound();
  await assertPageAccess((await headers()).get("x-pathname") ?? "/dashboard/admin/suppliers");
  const user = await getCurrentUser();
  if (!user || !isAdmin(user)) notFound();

  const admin = getSupabaseAdmin();
  const written: { landing_id: string; suppliers: unknown }[] = [];
  // the database returns at most 1000 rows at a time
  for (let from = 0; ; from += 1000) {
    const { data } = await admin.from("landing_followups").select("landing_id, suppliers").order("landing_id").range(from, from + 999);
    written.push(...((data ?? []) as typeof written));
    if ((data?.length ?? 0) < 1000) break;
  }
  const byLanding = new Map(written.map((w) => [w.landing_id, cleanSuppliers(w.suppliers)]));
  const ids = [...byLanding].filter(([, list]) => list.length).map(([id]) => id);

  const sources: SupplierSource[] = [];
  const orgs = new Map<string, boolean>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await admin.from("landings").select("id, course, sector, organization_id").in("id", ids.slice(i, i + 200));
    for (const l of data ?? []) {
      const key = String(l.organization_id ?? "");
      if (!orgs.has(key)) orgs.set(key, await assertSameOrgForLanding(user, l.organization_id as string | null));
      if (!orgs.get(key)) continue;
      const course = (l.course ?? {}) as Record<string, unknown>;
      const sector = String(l.sector ?? course.sector ?? "");
      sources.push({
        landingId: l.id as string,
        title: String(course.title ?? l.id),
        guide: String(course.instructorName ?? ""),
        areas: Array.isArray(course.programAreas) ? (course.programAreas as string[]) : [],
        sector: SECTOR_OPTIONS.find((o) => o.value === sector)?.label ?? "",
        suppliers: byLanding.get(l.id as string) ?? [],
      });
    }
  }

  const filters = [
    ...AREA_KINDS.map((k) => ({ key: k as string, label: AREA_KIND_LABEL[k], options: areasOfKind(k) })),
    { key: "sector", label: "מגזר", options: SECTOR_OPTIONS.map((o) => o.label) },
  ];
  const chosen = filters.filter((f) => f.options.includes(query[f.key] ?? ""));
  // a filter narrows the activities, so the rating shown is the one from there
  const rows = summarizeSuppliers(
    sources.filter((s) => chosen.every((f) => (f.key === "sector" ? s.sector === query.sector : s.areas.includes(query[f.key]!))))
  );

  return (
    <DashboardShell title="ספקים" subtitle="ספקים שמדריכים כתבו עליהם, לפי הדירוג שנתנו.">
      <AdminSubNav />
      <div className="max-w-3xl space-y-4">
        <form className="grid grid-cols-2 gap-2 rounded-2xl border p-3 sm:grid-cols-4" style={card}>
          {filters.map((f) => (
            <label key={f.key} className="space-y-1 text-sm font-semibold" style={strong}>
              <span className="block">{f.label}</span>
              <select name={f.key} defaultValue={query[f.key] ?? ""} className="h-11 w-full rounded-lg border px-2" style={card}>
                <option value="">הכול</option>
                {f.options.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </label>
          ))}
          <button className="av-btn av-btn-primary col-span-2 sm:col-span-4">סינון</button>
          {chosen.length > 0 && <Link className="col-span-2 text-center text-sm underline sm:col-span-4" style={strong} href="/dashboard/admin/suppliers">ניקוי הסינון</Link>}
        </form>

        {rows.length === 0 && (
          <p className="text-sm" style={muted}>
            {chosen.length ? "אין ספקים בסינון הזה." : "עוד לא נכתבו ספקים. הם נוספים בלשונית „סיום” של כל מענה."}
          </p>
        )}

        {rows.map((r) => (
          <details key={r.name} className="rounded-2xl border p-4" style={card}>
            <summary className="cursor-pointer space-y-1">
              <span className="font-bold" style={strong}>{r.name}</span>{" "}
              <span className="font-bold" style={strong}>
                {r.rating === null ? "· בלי דירוג" : <>· <span aria-hidden>★</span> {r.rating} <span className="font-normal text-sm" style={muted}>מתוך 5 ({r.ratings === 1 ? "דירוג אחד" : `${r.ratings} דירוגים`})</span></>}
              </span>
              <span className="block text-sm" style={muted}>{r.what.join(" · ")}</span>
              <span className="flex flex-wrap gap-1">
                {[...r.areas, ...r.sectors.map((s) => `מגזר: ${s}`)].map((tag) => (
                  <span key={tag} className="rounded-full px-2 py-0.5 text-xs" style={{ background: "var(--brand-accent-soft)", color: "var(--brand-text)" }}>{tag}</span>
                ))}
              </span>
            </summary>
            <div className="mt-3 space-y-3 text-sm" style={strong}>
              {r.contacts.length > 0 && <p><b>איש קשר:</b> {r.contacts.join(" · ")}</p>}
              {r.entries.map((e, i) => (
                <div key={`${e.landingId}-${i}`} className="border-t pt-2" style={{ borderColor: "var(--brand-border)" }}>
                  <Link className="font-semibold underline" href={`/dashboard/my/${e.landingId}/followup?tab=finish`}>{e.title}</Link>
                  <span style={muted}>{[e.guide, e.rating && `${e.rating} מתוך 5`].filter(Boolean).map((t) => ` · ${t}`)}</span>
                  {e.opinion && <p className="whitespace-pre-wrap">{e.opinion}</p>}
                </div>
              ))}
            </div>
          </details>
        ))}
      </div>
    </DashboardShell>
  );
}
