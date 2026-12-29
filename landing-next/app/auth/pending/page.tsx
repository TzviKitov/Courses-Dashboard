import Link from "next/link";
import { redirect } from "next/navigation";
import { BecomeGuideButton } from "@/components/auth/BecomeGuideButton";
import { RequestLearnersAccessButton } from "@/components/auth/RequestLearnersAccessButton";
import {
  canCreateCourses,
  isPendingInstructor,
} from "@/lib/auth/admin";
import { getProfile } from "@/lib/auth/profiles";
import { getCurrentUser } from "@/lib/supabase/ssr";

export const metadata = {
  title: "ממתין לאישור",
};

export default async function PendingPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login?redirect=/auth/pending");

  if (canCreateCourses(user)) {
    redirect("/dashboard/my");
  }

  const profile = await getProfile(user.id);
  const pending = isPendingInstructor(user) || profile?.status === "pending";
  const isInstructorActive =
    profile?.role === "instructor" && profile?.status === "active";
  const showRequestAccess =
    isInstructorActive &&
    !profile.can_view_all_learners &&
    !profile.requested_all_learners_at;

  return (
    <main
      className="min-h-screen flex items-center justify-center p-4"
      style={{ background: "var(--brand-bg, #f8fafc)" }}
    >
      <div
        className="w-full max-w-md rounded-2xl border p-6 text-center"
        style={{
          background: "var(--brand-surface, #fff)",
          borderColor: "var(--brand-border, #e2e8f0)",
        }}
      >
        {pending ? (
          <>
            <h1 className="av-h2 mb-2">מדריך/ה — ממתין/ה לאישור מנהל</h1>
            <p className="text-sm mb-6" style={{ color: "var(--brand-text-muted)" }}>
              החשבון שלך אומת, אך עדיין אינו מדריך פעיל. מנהל המערכת יאשר את
              ההרשמה; עד אז לא ניתן ליצור מענים. אחרי האישור נכנסים שוב כרגיל.
            </p>
          </>
        ) : (
          <>
            <h1 className="av-h2 mb-2">עוד צעד אחד</h1>
            <p className="text-sm mb-4" style={{ color: "var(--brand-text-muted)" }}>
              נכנסתם בהצלחה{user.email ? ` עם ${user.email}` : ""}, אבל החשבון עדיין לא רשום כמדריך. לוחצים כאן,
              ומנהל המערכת מאשר.
            </p>
            <p className="text-sm mb-4" style={{ color: "var(--brand-text-muted)" }}>
              קיבלתם הזמנה במייל? התנתקו והיכנסו דרך הקישור שבמייל.
            </p>
            {!isInstructorActive && <BecomeGuideButton />}
          </>
        )}

        {showRequestAccess && (
          <div className="mb-6 text-right">
            <p className="text-sm mb-2" style={{ color: "var(--brand-text-muted)" }}>
              לאחר אישור, ניתן לבקש גישה לנתוני נערים מכל המענים (רק לנערים שנרשמו למענים שלך).
            </p>
            <RequestLearnersAccessButton />
          </div>
        )}

        {isInstructorActive && profile.requested_all_learners_at && !profile.can_view_all_learners && (
          <p className="text-sm mb-4" style={{ color: "var(--brand-accent)" }}>
            בקשת הגישה לנתוני נערים נשלחה וממתינה לאישור מנהל.
          </p>
        )}

        <div className="flex flex-col gap-2">
          <Link
            href="/dashboard"
            className="h-11 inline-flex items-center justify-center rounded-lg border text-sm font-medium"
            style={{ borderColor: "var(--brand-border)" }}
          >
            חזרה לגלריה
          </Link>
          <form action="/auth/sign-out" method="post">
            <button
              type="submit"
              className="w-full h-11 rounded-lg text-sm"
              style={{ color: "var(--brand-text-muted)" }}
            >
              התנתק
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
