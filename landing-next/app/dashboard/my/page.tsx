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
import { isLastRegistrationDay } from "@/lib/landings/availability";
import { dueMissing, participantsByLanding } from "@/lib/followups/missing";
import { STAGE_LABEL } from "@/lib/followups/model";
import { getProfile } from "@/lib/auth/profiles";
import { getCurrentUser } from "@/lib/supabase/ssr";
import { getSupabaseAdmin, isSupabaseDbEnabled } from "@/lib/supabase/server";
import { StaffCourseCard, type StaffCourseItem } from "@/components/dashboard/StaffCourseCard";
import { MyCoursesActions } from "./MyCoursesActions";
import { MyDetailsCard } from "@/components/dashboard/MyDetailsCard";
import { MyLogosCard } from "@/components/dashboard/MyLogosCard";
import { TrashSection } from "@/components/dashboard/TrashSection";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "המענים שלי",
};

interface MyCourseRow {
  id: string;
  course: { title?: string; description?: string; courseType?: string };
  assets: { bannerThumbUrl?: string };
  start_date: string | null;
  end_date: string | null;
  is_public: boolean;
  created_at: string;
  likes_count?: number;
}

export default async function MyDashboardPage() {
  if (!isSupabaseDbEnabled()) {
    return (
      <DashboardShell title="המענים שלי">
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
    .select("id, course, assets, start_date, end_date, is_public, created_at")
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
  const staffItems = (staffData ?? []) as StaffCourseItem[];

  const items = rows.map((row) => ({
    ...(row as Omit<MyCourseRow, "likes_count">),
    likes_count: likesCount.get(row.id as string) ?? 0,
  })) as MyCourseRow[];

  const closingToday = items.filter((item) =>
    isLastRegistrationDay({
      startDate: item.start_date,
      endDate: item.end_date,
      courseType: item.course?.courseType,
    })
  );

  // acceptance, completion or follow-up that is due and still missing
  const participants = await participantsByLanding(items.map((item) => item.id));
  const waiting = items.flatMap((item) =>
    dueMissing(item.start_date, item.end_date, participants.get(item.id) ?? [], new Date(), item.course?.courseType).map((m) => ({ ...m, id: item.id, title: item.course?.title || "מענה" }))
  );

  return (
    <DashboardShell
      title="המענים שלי"
      subtitle={`מחובר כ-${user.email ?? "מדריך"}. כאן מוצגים המענים שלך, ומתחתיהם הכשרות ומענים לצוות.`}
      actions={
        <div className="flex gap-2">
        <Link
          href="/dashboard/my/help"
          className="px-3 py-2 text-xs font-medium rounded-md border hover-nudge"
          style={{ borderColor: "var(--brand-border)", color: "var(--brand-text-muted)" }}
        >
          הדרכה
        </Link>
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
        </div>
      }
    >
      {closingToday.map((item) => (
        <div
          key={item.id}
          role="alert"
          className="mb-4 rounded-xl border-2 p-4"
          style={{ borderColor: "var(--brand-accent)", background: "var(--brand-accent-soft)" }}
        >
          <p className="text-sm font-bold mb-3" style={{ color: "var(--brand-text)" }}>
            ההרשמה ל&quot;{item.course?.title || "מענה"}&quot; נסגרת מחר. רוצים להאריך או לשנות?
          </p>
          <div className="flex flex-wrap gap-2">
            <Link href={`/dashboard/my/${item.id}/edit`} className="av-btn av-btn-primary">
              להאריך או לשנות תאריך
            </Link>
          </div>
          <p className="mt-2 text-xs" style={{ color: "var(--brand-text-muted)" }}>
            כדי להאריך משנים את תאריך ההתחלה. אם לא עושים כלום, ההרשמה נסגרת.
          </p>
        </div>
      ))}

      {waiting.length > 0 && (
        <section className="mb-6 rounded-xl border-2 p-4 space-y-2" style={{ borderColor: "#E0B100", background: "#FFF6D6", color: "#5A4500" }}>
          <h2 className="font-bold">מחכה למילוי</h2>
          {waiting.map((w) => (
            <Link key={`${w.id}-${w.stage}`} href={`/dashboard/my/${w.id}/followup?tab=${w.stage}`} className="block min-h-11 rounded-lg bg-white px-3 py-2 text-sm underline" style={{ color: "var(--brand-text)" }}>
              {w.title}: {STAGE_LABEL[w.stage]}, {w.count === 1 ? "משתתף אחד" : `${w.count} משתתפים`}
            </Link>
          ))}
        </section>
      )}

      <MyDetailsCard />

      <MyLogosCard />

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
                בקשת הגישה לנתוני נערים מכל המענים ממתינה לאישור מנהל.
              </p>
            ) : (
              <>
                <p className="text-sm mb-3" style={{ color: "var(--brand-text)" }}>
                  אפשר לבקש גישה לנתוני נער שנרשם למענה שלך — גם במענים אחרים.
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
            עדיין לא יצרת מענים.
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
              badge={<VisibilityBadge isPublic={item.is_public} endDate={item.end_date} />}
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
                    <Th>מענה</Th>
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
                        <VisibilityBadge isPublic={item.is_public} endDate={item.end_date} />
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
            הכשרות ומענים לצוות
          </h2>
          <p className="text-sm mb-4" style={{ color: "var(--brand-text-muted)" }}>
            פנימי: לא מופיע בגלריה ומוצג רק למדריכים מחוברים.
          </p>
          <div className="grid gap-3 md:grid-cols-2">
            {staffItems.map((item) => (
              <StaffCourseCard key={item.id} item={item} />
            ))}
          </div>
        </section>
      )}

      <TrashSection />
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
