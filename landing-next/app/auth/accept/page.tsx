"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { getSupabaseBrowser } from "@/lib/supabase/browser";

function AcceptInner() {
  const params = useSearchParams();
  const tokenHash = params.get("token_hash") || "";
  // whose invitation this mail belongs to: the Google account chosen here gets its permissions
  const invite = params.get("invite") || "";
  const [failed, setFailed] = useState(!tokenHash);
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const onContinue = async () => {
    setLoading(true);
    try {
      const supabase = getSupabaseBrowser();
      const { error: otpErr } = await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type: "recovery",
      });
      if (otpErr) throw otpErr;
      window.location.href = "/auth/set-password";
    } catch {
      // An old or used link is not an error for the person: if they are already signed in, take
      // them in; otherwise offer a permanent link by mail.
      try {
        const { data } = await getSupabaseBrowser().auth.getUser();
        if (data.user) {
          window.location.href = "/dashboard";
          return;
        }
      } catch {
        // fall through to the recovery form
      }
      setFailed(true);
      setLoading(false);
    }
  };

  const sendNewLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendError(null);
    setSending(true);
    try {
      const res = await fetch("/api/auth/accept-recover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      if (!res.ok) throw new Error("send failed");
      setSent(true);
    } catch {
      setSendError("לא הצלחנו לשלוח כרגע. בדקו את כתובת המייל ונסו שוב בעוד דקה.");
    }
    setSending(false);
  };

  const google = (
    <a
      href={`/auth/oauth?provider=google&intent=login&redirect=%2Fdashboard${invite ? `&invite=${encodeURIComponent(invite)}` : ""}`}
      className="av-btn av-btn-ghost w-full inline-flex justify-center"
    >
      {failed ? "כניסה עם Google, בלי קישור ובלי סיסמה" : "או כניסה עם Google"}
    </a>
  );

  return (
    <main
      className="min-h-screen flex items-center justify-center p-4"
      style={{ background: "var(--brand-bg, #f8fafc)" }}
    >
      <div
        className="w-full max-w-md rounded-2xl border p-6 space-y-4 text-center"
        style={{
          background: "var(--brand-surface, #fff)",
          borderColor: "var(--brand-border, #e2e8f0)",
        }}
      >
        <h1 className="av-h2">ברוכים הבאים</h1>

        {!failed && (
          <>
            <p className="text-sm">לחצו על הכפתור כדי להמשיך להגדרת סיסמה.</p>
            <button
              type="button"
              onClick={() => void onContinue()}
              disabled={loading}
              className="av-btn av-btn-primary w-full"
            >
              {loading ? "רגע..." : "המשך להגדרת סיסמה"}
            </button>
            <div className="grid gap-2 pt-1">{google}</div>
          </>
        )}

        {failed && (
          <div className="space-y-3">
            <p className="text-sm">
              הקישור הזה כבר לא פעיל, וזה בסדר. אפשר להיכנס עם Google, או לקבל במייל קישור חדש שלא פג.
            </p>
            <div className="grid gap-2">{google}</div>
            {sent ? (
              <p className="text-sm" role="status">
                אם יש חשבון עם המייל הזה, שלחנו אליו עכשיו קישור חדש. בדקו גם בספאם.
              </p>
            ) : (
              <form onSubmit={(e) => void sendNewLink(e)} className="space-y-2 pt-2 border-t" style={{ borderColor: "var(--brand-border, #e2e8f0)" }}>
                <label className="block text-sm font-medium text-start" htmlFor="accept-email">
                  המייל שאליו קיבלתם את ההזמנה
                </label>
                <input
                  id="accept-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="av-input"
                  dir="ltr"
                  autoComplete="email"
                />
                {sendError && (
                  <p className="text-sm text-red-600" role="alert">
                    {sendError}
                  </p>
                )}
                <button type="submit" disabled={sending || !email.includes("@")} className="av-btn av-btn-primary w-full">
                  {sending ? "שולח..." : "שלחו לי קישור חדש"}
                </button>
              </form>
            )}
            <a href="/auth/login" className="block text-sm underline">
              כבר יש לי סיסמה, כניסה
            </a>
          </div>
        )}
      </div>
    </main>
  );
}

export default function AcceptPage() {
  return (
    <Suspense fallback={null}>
      <AcceptInner />
    </Suspense>
  );
}
