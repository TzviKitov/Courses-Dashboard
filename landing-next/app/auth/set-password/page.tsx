"use client";

import Link from "next/link";
import { useState } from "react";
import {
  PasswordRequirements,
  usePasswordField,
} from "@/components/auth/PasswordRequirements";
import { hebrewAuthError } from "@/lib/auth/messages";
import { getSupabaseBrowser } from "@/lib/supabase/browser";

export default function SetPasswordPage() {
  const { password, setPassword, validation } = usePasswordField();
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!validation.ok) {
      setError("הסיסמה לא עומדת בדרישות");
      return;
    }
    if (password !== confirm) {
      setError("הסיסמאות אינן תואמות");
      return;
    }
    setLoading(true);
    try {
      const supabase = getSupabaseBrowser();
      const { error: updErr } = await supabase.auth.updateUser({
        password,
        data: { needs_password: false },
      });
      if (updErr) throw updErr;
      // already signed in: straight into the system, nothing more to type
      setDone(true);
      window.location.href = "/dashboard/my";
    } catch (err) {
      setError(hebrewAuthError(err, "לא הצלחנו לשמור את הסיסמה. נסו שוב."));
      setLoading(false);
    }
  };

  return (
    <main
      className="min-h-screen flex items-center justify-center p-4"
      style={{ background: "var(--brand-bg, #f8fafc)" }}
    >
      <div
        className="w-full max-w-md rounded-2xl border p-6"
        style={{
          background: "var(--brand-surface, #fff)",
          borderColor: "var(--brand-border, #e2e8f0)",
        }}
      >
        <h1 className="av-h2 mb-4">הגדרת סיסמה</h1>
        {done ? (
          <p className="text-sm">
            הסיסמה נשמרה, מעבירים אתכם למערכת.{" "}
            <Link href="/dashboard/my" className="underline" style={{ color: "var(--brand-accent)" }}>
              לכניסה
            </Link>
          </p>
        ) : (
          <form onSubmit={onSubmit} className="space-y-3">
            <div>
              <label htmlFor="new-password" className="block text-sm mb-1">סיסמה חדשה</label>
              <input id="new-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="av-input"
                dir="ltr"
              />
              <PasswordRequirements password={password} />
            </div>
            <div>
              <label htmlFor="confirm-password" className="block text-sm mb-1">אימות סיסמה</label>
              <input id="confirm-password"
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className="av-input"
                dir="ltr"
              />
            </div>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <button
              type="submit"
              disabled={loading || !validation.ok}
              className="av-btn av-btn-primary w-full"
            >
              שמור
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
