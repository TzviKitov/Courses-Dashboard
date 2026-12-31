"use client";

import { useState } from "react";

/** For someone who is signed in (for example with Google) but never registered as a guide. */
export function BecomeGuideButton() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const ask = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/session-bootstrap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ intent: "instructor_signup" }),
      });
      if (!res.ok) throw new Error("request failed");
      window.location.reload();
    } catch {
      setError("הבקשה לא נשלחה. נסו שוב.");
      setBusy(false);
    }
  };

  return (
    <div className="mb-4">
      <button type="button" onClick={() => void ask()} disabled={busy} className="av-btn av-btn-primary w-full">
        {busy ? "שולח..." : "אני מדריך/ה, שלחו לאישור"}
      </button>
      {error && (
        <p className="mt-2 text-sm text-red-600" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
