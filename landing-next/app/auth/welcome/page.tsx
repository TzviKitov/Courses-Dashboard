import { readWelcomeToken } from "@/lib/auth/welcome-token";
import { getProfile } from "@/lib/auth/profiles";
import { getSupabaseAdmin, isSupabaseDbEnabled } from "@/lib/supabase/server";
import { WelcomeActions } from "./WelcomeActions";

export const dynamic = "force-dynamic";
export const metadata = { title: "ברוכים הבאים", robots: { index: false } };

/**
 * The page behind the permanent invitation link. Opening it changes nothing (mail scanners and
 * repeated clicks are harmless); the buttons do the work.
 */
export default async function WelcomePage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t } = await searchParams;
  const userId = readWelcomeToken(t);

  let firstName = "";
  let mode: "new" | "returning" = "returning";
  let email = "";
  let closed = false;
  if (userId && isSupabaseDbEnabled()) {
    try {
      const { data } = await getSupabaseAdmin().auth.admin.getUserById(userId);
      // "new" until a password was actually saved (same rule as /api/auth/welcome).
      mode =
        data.user && (!data.user.last_sign_in_at || data.user.user_metadata?.needs_password === true)
          ? "new"
          : "returning";
      email = data.user?.email ?? "";
      const profile = await getProfile(userId);
      closed = profile?.status === "disabled";
      firstName = (profile?.display_name || "").trim().split(/\s+/)[0] || "";
    } catch {
      mode = "returning";
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-4" style={{ background: "var(--brand-bg, #f8fafc)" }}>
      <div
        className="w-full max-w-md rounded-2xl border p-6 space-y-4 text-center"
        style={{ background: "var(--brand-surface, #fff)", borderColor: "var(--brand-border, #e2e8f0)" }}
      >
        <h1 className="av-h2">{firstName ? `שלום ${firstName}, ברוכים הבאים` : "ברוכים הבאים"}</h1>
        {userId && closed ? (
          <div className="space-y-3">
            <p className="text-sm">ההזמנה הזאת כבר נוצלה. נכנסים עם החשבון שבחרתם.</p>
            <a href="/auth/login" className="av-btn av-btn-primary w-full inline-flex justify-center">
              כניסה
            </a>
          </div>
        ) : userId ? (
          <>
            {email && (
              <p className="text-sm">
                ההזמנה נשלחה אל <bdi className="font-bold">{email}</bdi>.
              </p>
            )}
            {mode === "new" && <p className="text-sm">כדי להתחיל, בחרו סיסמה (או היכנסו עם Google, גם בחשבון אחר).</p>}
            <WelcomeActions token={t as string} mode={mode} />
          </>
        ) : (
          <div className="space-y-3">
            <p className="text-sm">לא הצלחנו לזהות את הקישור, אבל אפשר להיכנס או לקבל קישור חדש.</p>
            <a href="/auth/login" className="av-btn av-btn-primary w-full inline-flex justify-center">
              כניסה
            </a>
            <a href="/auth/forgot-password" className="av-btn av-btn-secondary w-full inline-flex justify-center">
              שכחתי סיסמה
            </a>
          </div>
        )}
      </div>
    </main>
  );
}
