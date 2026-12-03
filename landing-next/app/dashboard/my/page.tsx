import Link from "next/link";
import { headers } from "next/headers";
import { DashboardShell } from "@/components/dashboard";
import {
  ManagementRecordCard,
  RecordMeta,
  ResponsiveRecords,
  VisibilityBadge,
} from "@/components/dashboard/ResponsiveRecords";
import { RequestLearnersAccessButton } from "@/components/auth/RequestLearnersAccessButton";
import { assertPageAccess } from "@/lib/auth/guards";
import { getProfile } from "@/lib/auth/profiles";
import { getCurrentUser } from "@/lib/supabase/ssr";
import { getSupabaseAdmin, isSupabaseDbEnabled } from "@/lib/supabase/server";
import { MyCoursesActions } from "./MyCoursesActions";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "הקורסים שלי",
};

interface MyCourseRow {
  id: string;
  course: { title?: string; description?: string };
  assets: { bannerThumbUrl?: string };
  start_date: string | null;
  is_public: boolean;
  created_at: string;
  likes_count?: number;
}

export default async function MyDashboardPage() {
  if (!isSupabaseDbEnabled()) {
    return (
      <DashboardShell title="הקורסים שלי">
        <NotConfiguredNotice />
      </DashboardShell>
    );
  }

  const pathname = (await headers()).get("x-pathname") ?? "/dashboard/my";
  await assertPageAccess(pathname);

  const user = await getCurrentUser();
  if (!user) return null;

  const profile = await getProfile(user.id);

  const admin = getSupabaseAdmin();
  const { data: coRows } = await admin
    .from("landing_instructors")
    .select("landing_id")
    .eq("user_id", user.id);
  const coIds = (coRows ?? []).map((r: { landing_id: string }) => r.landing_id);

  // Avoid landings_with_like_count (correlated subquery per row); count likes in one query.
  let query = admin
    .from("landings")
    .select("id, course, assets, start_date, is_public, created_at")
    .order("created_at", { ascending: false });

  if (coIds.length > 0) {
    query = query.or(`owner_id.eq.${user.id},id.in.(${coIds.join(",")})`);
  } else {
    query = query.eq("owner_id", user.id);
  }

  const { data, error } = await query;

  if (error) {
    console.error("Failed to load my courses:", error);
  }

  const rows = data ?? [];
  const ids = rows.map((r) => r.id as string);
  const likesCount = new Map<string, number>();
  if (ids.length > 0) {
    const { data: likes } = await admin
      .from("likes")
      .select("landing_id")
      .in("landing_id", ids);
    for (const row of likes ?? []) {
      const lid = row.landing_id as string;
      likesCount.set(lid, (likesCount.get(lid) ?? 0) + 1);
    }
  }

  // Courses and trainings for the staff (audience "guides") are internal: never in the gallery,
  // and listed here for every signed-in guide, next to their own courses.
  const { data: staffData } = await admin
    .from("landings")
    .select("id, course, assets, start_date, end_date")
    .eq("course->>audienceCategory", "guides")
    .order("created_at", { ascending: false })
    .limit(200);
  const staffItems = (staffData ?? []) as {
    id: string;
    course: { title?: string; description?: string };
    assets: { bannerThumbUrl?: string };
    start_date: string | null;
    end_date: string | null;
  }[];

  const items = rows.map((row) => ({
    ...(row as Omit<MyCourseRow, "likes_count">),
    likes_count: likesCount.get(row.id as string) ?? 0,
  })) as MyCourseRow[];

  return (
    <DashboardShell
      title="הקורסים שלי"
      subtitle={`מחובר כ-${user.email ?? "מדריך"}. כאן מוצגים הקורסים שלך, ומתחתיהם הכשרות וקורסים לצוות.`}
      actions={
        <form action="/auth/sign-out" method="post">
          <button
            type="submit"
            className="px-3 py-2 text-xs font-medium rounded-md border hover-nudge"
            style={{
              borderColor: "var(--brand-border)",
              color: "var(--brand-text-muted)",
            }}
          >
            התנתק
          </button>
        </form>
      }
    >
      {profile?.role === "instructor" &&
        profile.status === "active" &&
        !profile.can_view_all_learners && (
          <div
            className="mb-6 rounded-xl border p-4"
            style={{
              borderColor: "var(--brand-border)",
              background: "var(--brand-accent-soft)",
            }}
          >
            {profile.requested_all_learners_at ? (
              <p className="text-sm" style={{ color: "var(--brand-text)" }}>
                בקשת הגישה לנתוני נערים מכל הקורסים ממתינה לאישור מנהל.
              </p>
            ) : (
              <>
                <p className="text-sm mb-3" style={{ color: "var(--brand-text)" }}>
                  אפשר לבקש גישה לנתוני נער שנרשם לקורס שלך — גם בקורסים אחרים.
                </p>
                <RequestLearnersAccessButton />
              </>
            )}
          </div>
        )}

      {items.length === 0 ? (
        <div
          className="rounded-2xl border p-10 text-center"
          style={{
            background: "var(--brand-surface)",
            borderColor: "var(--brand-border)",
          }}
        >
          <p className="text-sm mb-4" style={{ color: "var(--brand-text-muted)" }}>
            עדיין לא יצרת קורסים.
          </p>
          <Link
            href="/create"
            className="inline-block px-4 py-2 rounded-md text-white text-sm font-bold hover-nudge"
            style={{ background: "var(--brand-accent)" }}
          >
            צור את המענה הראשון
          </Link>
        </div>
      ) : (
        <ResponsiveRecords
          cards={items.map((item) => (
            <ManagementRecordCard
              key={item.id}
              media={
                item.assets?.bannerThumbUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={item.assets.bannerThumbUrl}
                    alt=""
                    className="w-16 h-12 object-cover rounded shrink-0"
                    loading="lazy"
                  />
                ) : null
              }
              title={
                <Link
                  href={`/l/${item.id}`}
                  className="hover:underline hover-wiggle"
                  style={{ color: "var(--brand-text)" }}
                >
                  {item.course?.title || "ללא כותרת"}
                </Link>
              }
              subtitle={item.course?.description}
              badge={<VisibilityBadge isPublic={item.is_public} />}
              actions={
                <MyCoursesActions landingId={item.id} isPublic={item.is_public} />
              }
            >
              <RecordMeta
                items={[
                  { label: "תאריך פתיחה", value: item.start_date || "—" },
                  { label: "לייקים", value: item.likes_count ?? 0 },
                ]}
              />
            </ManagementRecordCard>
          ))}
          table={
            <div
              className="overflow-x-auto rounded-2xl border"
              style={{ borderColor: "var(--brand-border)" }}
            >
              <table className="w-full text-sm" style={{ background: "var(--brand-surface)" }}>
                <thead style={{ background: "var(--brand-accent-soft)" }}>
                  <tr>
                    <Th>קורס</Th>
                    <Th>תאריך פתיחה</Th>
                    <Th>סטטוס</Th>
                    <Th>לייקים</Th>
                    <Th>פעולות</Th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr
                      key={item.id}
                      className="border-t"
                      style={{ borderColor: "var(--brand-border)" }}
                    >
                      <td className="p-3">
                        <div className="flex items-center gap-3">
                          {item.assets?.bannerThumbUrl && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={item.assets.bannerThumbUrl}
                              alt=""
                              className="w-14 h-10 object-cover rounded"
                              loading="lazy"
                            />
                          )}
                          <div>
                            <Link
                              href={`/l/${item.id}`}
                              className="font-bold hover:underline hover-wiggle"
                              style={{ color: "var(--brand-text)" }}
                            >
                              {item.course?.title || "ללא כותרת"}
                            </Link>
                            <p
                              className="text-xs line-clamp-1"
                              style={{ color: "var(--brand-text-muted)" }}
                            >
                              {item.course?.description}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="p-3" style={{ color: "var(--brand-text-muted)" }}>
                        {item.start_date || "—"}
                      </td>
                      <td className="p-3">
                        <VisibilityBadge isPublic={item.is_public} />
                      </td>
                      <td
                        className="p-3 tabular-nums"
                        style={{ color: "var(--brand-text)" }}
                      >
                        {item.likes_count ?? 0}
                      </td>
                      <td className="p-3">
                        <MyCoursesActions
                          landingId={item.id}
                          isPublic={item.is_public}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          }
        />
      )}

      {staffItems.length > 0 && (
        <section className="mt-12" aria-labelledby="staff-courses">
          <h2 id="staff-courses" className="text-lg font-bold mb-1" style={{ color: "var(--brand-text)" }}>
            הכשרות וקורסים לצוות
          </h2>
          <p className="text-sm mb-4" style={{ color: "var(--brand-text-muted)" }}>
            פנימי: לא מופיע בגלריה ומוצג רק למדריכים מחוברים.
          </p>
          <ResponsiveRecords
            cards={staffItems.map((item) => (
              <ManagementRecordCard
                key={item.id}
                title={
                  <Link
                    href={`/l/${item.id}`}
                    className="hover:underline"
                    style={{ color: "var(--brand-text)" }}
                  >
                    {item.course?.title || "ללא כותרת"}
                  </Link>
                }
                subtitle={item.course?.description}
              >
                <RecordMeta
                  items={[
                    { label: "תאריך פתיחה", value: item.start_date || "—" },
                    { label: "תאריך סיום", value: item.end_date || "—" },
                  ]}
                />
              </ManagementRecordCard>
            ))}
            table={
              <div className="overflow-x-auto rounded-2xl border" style={{ borderColor: "var(--brand-border)" }}>
                <table className="w-full text-sm" style={{ background: "var(--brand-surface)" }}>
                  <thead style={{ background: "var(--brand-accent-soft)" }}>
                    <tr>
                      <Th>הכשרה / קורס</Th>
                      <Th>תאריך פתיחה</Th>
                      <Th>תאריך סיום</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {staffItems.map((item) => (
                      <tr key={item.id} className="border-t" style={{ borderColor: "var(--brand-border)" }}>
                        <td className="p-3">
                          <Link href={`/l/${item.id}`} className="hover:underline" style={{ color: "var(--brand-text)" }}>
                            {item.course?.title || "ללא כותרת"}
                          </Link>
                        </td>
                        <td className="p-3">{item.start_date || "—"}</td>
                        <td className="p-3">{item.end_date || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            }
          />
        </section>
      )}
    </DashboardShell>
  );
}

function Th({ children }: { children: React.ReactNode }) {
  return (
    <th
      className="p-3 text-right text-xs font-semibold"
      style={{ color: "var(--brand-accent)" }}
    >
      {children}
    </th>
  );
}

function NotConfiguredNotice() {
  return (
    <div
      className="rounded-2xl border p-8 text-center"
      style={{
        background: "var(--brand-surface)",
        borderColor: "var(--brand-border)",
      }}
    >
      <p className="text-sm mb-2" style={{ color: "var(--brand-text)" }}>
        ניהול מדריך דורש Supabase + USE_SUPABASE_DB=true.
      </p>
      <p className="text-xs" style={{ color: "var(--brand-text-muted)" }}>
        ראה SUPABASE_SETUP.md כדי להפעיל מסד נתונים ו-Auth.
      </p>
    </div>
  );
}
