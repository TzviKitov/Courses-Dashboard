"use client";

import { useState } from "react";
import { getSupabaseBrowser } from "@/lib/supabase/browser";

type Mode = "new" | "returning";

/**
 * The buttons of the permanent welcome link. Nothing here can end in "expired":
 * every failure ends with a way forward (sign in, Google, or a fresh mail in one click).
 */
export function WelcomeActions({ token, mode }: { token: string; mode: Mode }) {
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // started as "new", but the server may tell us the person already signed in
  const [state, setState] = useState<Mode>(mode);

  const call = async (action: "start" | "resend") => {
    const res = await fetch("/api/auth/welcome", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ t: token, action }),
    });
    return { res, json: (await res.json().catch(() => ({}))) as Record<string, unknown> };
  };

  const resend = async () => {
    setBusy(true);
    setMessage(null);
    const { res } = await call("resend");
    setBusy(false);
    if (res.ok) setSent(true);
    else setMessage("לא הצלחנו לשלוח כרגע. נסו שוב בעוד דקה.");
  };

  const start = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const { res, json } = await call("start");
      if (res.status === 409) {
        setState("returning");
        setBusy(false);
        return;
      }
      const tokenHash = typeof json.tokenHash === "string" ? json.tokenHash : "";
      if (!res.ok || !tokenHash) throw new Error("start failed");
      const { error } = await getSupabaseBrowser().auth.verifyOtp({ token_hash: tokenHash, type: "recovery" });
      if (error) throw error;
      window.location.href = "/auth/set-password";
    } catch {
      // never a dead end: offer the mail instead
      setBusy(false);
      setMessage("משהו לא עבד. אפשר לקבל מייל חדש לקביעת סיסמה בלחיצה אחת.");
      setState("returning");
    }
  };

  return (
    <div className="space-y-3">
      {state === "new" && (
        <>
          <button type="button" disabled={busy} onClick={() => void start()} className="av-btn av-btn-primary w-full">
            {busy ? "רגע..." : "הגדרת סיסמה והתחלה"}
          </button>
          <a href="/auth/oauth?provider=google&intent=login&redirect=%2Fdashboard" className="av-btn av-btn-ghost w-full inline-flex justify-center">
            או כניסה עם Google, בלי סיסמה
          </a>
          <a href="/auth/oauth?provider=azure&intent=login&redirect=%2Fdashboard" className="av-btn av-btn-ghost w-full inline-flex justify-center">
            או כניסה עם Microsoft
          </a>
        </>
      )}

      {state === "returning" && (
        <>
          <p className="text-sm">כבר נכנסתם בעבר? מצוין, אפשר להיכנס ישר.</p>
          <a href="/auth/login" className="av-btn av-btn-primary w-full inline-flex justify-center">
            כניסה
          </a>
          <a href="/auth/oauth?provider=google&intent=login&redirect=%2Fdashboard" className="av-btn av-btn-ghost w-full inline-flex justify-center">
            כניסה עם Google
          </a>
          <a href="/auth/oauth?provider=azure&intent=login&redirect=%2Fdashboard" className="av-btn av-btn-ghost w-full inline-flex justify-center">
            כניסה עם Microsoft
          </a>
          <div className="pt-2 border-t" style={{ borderColor: "var(--brand-border, #e2e8f0)" }}>
            {sent ? (
              <p className="text-sm" role="status">
                שלחנו לכם מייל. בו תוכלו לקבוע סיסמה חדשה, או להיכנס עם Google או Microsoft. בדקו גם בספאם.
              </p>
            ) : (
              <>
                <p className="text-xs mb-2" style={{ color: "var(--brand-text-muted, #5F6B71)" }}>
                  שכחתם סיסמה, או לא סיימתם להגדיר אותה? נשלח לכם מייל לקביעת סיסמה חדשה.
                </p>
                <button type="button" disabled={busy} onClick={() => void resend()} className="av-btn av-btn-secondary w-full">
                  {busy ? "רגע..." : "שכחתי סיסמה, שלחו לי מייל"}
                </button>
              </>
            )}
          </div>
        </>
      )}

      {message && (
        <p className="text-sm" role="status">
          {message}
        </p>
      )}
    </div>
  );
}
