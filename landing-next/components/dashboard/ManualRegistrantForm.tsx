"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/ui/Toast";

const field =
  "w-full h-11 px-3 rounded-lg border bg-[var(--brand-surface)] text-sm outline-none focus:ring-2 focus:ring-[var(--brand-accent)]";

/**
 * A guide adds a registrant by hand (someone who joined late, registered by phone, or after
 * the registration closed). Used on the registrants page.
 */
export function ManualRegistrantForm({ landingId }: { landingId: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [birthYear, setBirthYear] = useState("");
  const [referral, setReferral] = useState("");
  const [notes, setNotes] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch(`/api/landings/${landingId}/registrations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName, phone, email, birthYear, referral, notes }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.error || "ההוספה נכשלה");
      toast("הנרשם נוסף", "success");
      setFullName("");
      setPhone("");
      setEmail("");
      setBirthYear("");
      setReferral("");
      setNotes("");
      router.refresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : "ההוספה נכשלה", "error");
    } finally {
      setBusy(false);
    }
  };

  const border = { borderColor: "var(--brand-border)" } as const;

  return (
    <section className="rounded-2xl border p-4" style={border}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-sm" style={{ color: "var(--brand-text)" }}>
            הוספת נרשם ידנית
          </h3>
          <p className="text-xs mt-1" style={{ color: "var(--brand-text-muted)" }}>
            למי שהצטרף בטלפון או אחרי שההרשמה באתר נסגרה. הנרשם מופיע ברשימה כמו כל נרשם אחר.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="h-10 px-4 rounded-lg border text-sm font-semibold shrink-0"
          style={border}
        >
          {open ? "סגירה" : "הוספה"}
        </button>
      </div>

      {open && (
        <form onSubmit={submit} className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-sm">
            שם מלא <span className="sr-only">(חובה)</span>
            <input className={field} style={border} value={fullName} onChange={(e) => setFullName(e.target.value)} required maxLength={120} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            טלפון
            <input className={field} style={border} dir="ltr" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required maxLength={40} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            מייל (לא חובה)
            <input className={field} style={border} dir="ltr" type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            שנת לידה (לא חובה)
            <input className={field} style={border} dir="ltr" inputMode="numeric" value={birthYear} onChange={(e) => setBirthYear(e.target.value)} maxLength={4} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            איך הגיע (לא חובה)
            <input className={field} style={border} value={referral} onChange={(e) => setReferral(e.target.value)} maxLength={80} />
          </label>
          <label className="flex flex-col gap-1 text-sm sm:col-span-2">
            הערה (לא חובה)
            <textarea
              className="w-full p-3 rounded-lg border text-sm outline-none focus:ring-2 focus:ring-[var(--brand-accent)] bg-[var(--brand-surface)]"
              style={border}
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={1000}
            />
          </label>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={busy}
              className="h-10 px-5 rounded-lg text-white text-sm font-semibold disabled:opacity-50"
              style={{ background: "var(--brand-accent)" }}
            >
              {busy ? "מוסיף..." : "הוספת הנרשם"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
