"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useToast } from "@/components/ui/Toast";
import { StaffSuggestionList, useStaffSuggestions } from "@/components/dashboard/StaffSuggestions";

export interface CoGuideItem {
  userId: string;
  name: string | null;
  email: string | null;
}

export interface PendingRequestItem {
  id: string;
  email: string;
  name: string | null;
}

interface CoGuidesPanelProps {
  landingId: string;
  guides: CoGuideItem[];
  /** Requests waiting for admin approval. */
  pending: PendingRequestItem[];
  /** Admins invite right away; everyone else sends a request. */
  isAdmin: boolean;
  /** Only the owner (or an admin) can add or remove. */
  canEdit: boolean;
  /** The activity's areas and domains: guides who work there are listed first. */
  areas: string[];
}

export function CoGuidesPanel({
  landingId,
  guides,
  pending,
  isAdmin,
  canEdit,
  areas,
}: CoGuidesPanelProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  // which field is being typed in, so the matching guides can be suggested under it
  const [focus, setFocus] = useState<"name" | "email" | null>(null);
  const found = useStaffSuggestions(focus === "name" ? name : email, focus !== null, areas);
  const suggestions = found.filter((f) => !guides.some((g) => g.email?.toLowerCase() === f.email.toLowerCase()));
  const [isPending, startTransition] = useTransition();
  const [inviteLink, setInviteLink] = useState<string | null>(null);

  const call = (
    method: "POST" | "DELETE",
    body: object,
    okMessage: (data: { status?: string; invited?: boolean }) => string
  ) => {
    setInviteLink(null);
    startTransition(async () => {
      try {
        const r = await fetch(`/api/landings/${landingId}/co-guides`, {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const data = await r.json().catch(() => ({}));
        if (!r.ok || !data.success) throw new Error(data.error || "הפעולה נכשלה");
        toast(okMessage(data), data.warning ? "error" : "success");
        if (method === "POST") {
          setEmail("");
          setName("");
          if (typeof data.inviteLink === "string") setInviteLink(data.inviteLink);
        }
        router.refresh();
      } catch (e) {
        toast(e instanceof Error ? e.message : "הפעולה נכשלה", "error");
      }
    });
  };

  return (
    <div className="space-y-4">
      {guides.length === 0 ? (
        <p className="text-sm" style={{ color: "var(--brand-text-muted)" }}>
          אין עדיין מדריך שותף במענה.
        </p>
      ) : (
        <ul className="space-y-2">
          {guides.map((g) => (
            <li
              key={g.userId}
              className="flex items-center justify-between gap-3 rounded-lg border p-3"
              style={{ borderColor: "var(--brand-border)" }}
            >
              <div className="min-w-0">
                <p className="text-sm font-bold truncate">{g.name || g.email || "מדריך"}</p>
                {g.name && g.email && (
                  <p
                    className="text-xs truncate"
                    dir="ltr"
                    style={{ color: "var(--brand-text-muted)" }}
                  >
                    {g.email}
                  </p>
                )}
              </div>
              {canEdit && (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => {
                    if (!confirm("להסיר את המדריך מהמענה?")) return;
                    call("DELETE", { userId: g.userId }, () => "המדריך הוסר מהמענה");
                  }}
                  className="text-xs underline min-h-12 px-2 disabled:opacity-50"
                  style={{ color: "#c43030" }}
                >
                  הסר
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {pending.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-bold" style={{ color: "var(--brand-text-muted)" }}>
            ממתינים לאישור מנהל
          </p>
          <ul className="space-y-1">
            {pending.map((p) => (
              <li key={p.id} className="text-sm" dir="auto">
                {p.name ? `${p.name} · ` : ""}
                <span dir="ltr">{p.email}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {canEdit ? (
        <form
          className="flex flex-col sm:flex-row gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!email.trim()) return;
            call("POST", { email, name }, (d) =>
              d.status === "requested"
                ? "הבקשה נשלחה לאישור מנהל. אחרי האישור המדריך יקבל הזמנה למייל"
                : d.invited
                  ? "המדריך נוסף ונשלחה לו הזמנה למייל"
                  : "המדריך נוסף למענה"
            );
          }}
        >
          <div className="relative sm:w-56">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onFocus={() => setFocus("name")}
              onClick={() => setFocus("name")}
              onBlur={() => setFocus((f) => (f === "name" ? null : f))}
              placeholder="בחרו מדריך מהרשימה"
              maxLength={80}
              autoComplete="off"
              className="w-full h-12 px-4 rounded-lg border bg-white text-gray-900"
              style={{ borderColor: "var(--brand-border)" }}
            />
            {focus === "name" && (
              <StaffSuggestionList
                items={suggestions}
                onPick={(p) => {
                  setName(p.name);
                  setEmail(p.email);
                  setFocus(null);
                }}
              />
            )}
          </div>
          <div className="relative flex-1">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onFocus={() => setFocus("email")}
              onClick={() => setFocus("email")}
              onBlur={() => setFocus((f) => (f === "email" ? null : f))}
              placeholder="מייל של המדריך השותף"
              dir="ltr"
              required
              autoComplete="off"
              className="w-full h-12 px-4 rounded-lg border bg-white text-gray-900"
              style={{ borderColor: "var(--brand-border)" }}
            />
            {focus === "email" && (
              <StaffSuggestionList
                items={suggestions}
                onPick={(p) => {
                  setName(p.name);
                  setEmail(p.email);
                  setFocus(null);
                }}
              />
            )}
          </div>
          <button
            type="submit"
            disabled={isPending}
            className="av-btn av-btn-primary disabled:opacity-50"
          >
            {isAdmin ? "הזמן מדריך שותף" : "שלח בקשה להזמנת מדריך"}
          </button>
        </form>
      ) : (
        <p className="text-xs" style={{ color: "var(--brand-text-muted)" }}>
          רק מנהל המענה הראשי יכול להוסיף או להסיר מדריכים.
        </p>
      )}

      {inviteLink && (
        <div className="space-y-2">
          <p className="text-xs" style={{ color: "var(--brand-text-muted)" }}>
            אם המייל לא הגיע (למשל נחסם בדואר העירוני), אפשר לשלוח את הקישור
            האישי הזה בוואטסאפ.
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              readOnly
              value={inviteLink}
              dir="ltr"
              onFocus={(e) => e.currentTarget.select()}
              className="flex-1 h-12 px-3 rounded-lg border bg-white text-gray-900 text-xs"
              style={{ borderColor: "var(--brand-border)" }}
            />
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard
                  .writeText(inviteLink)
                  .then(() => toast("הקישור הועתק", "success"))
                  .catch(() => toast("העתקה נכשלה, סמן והעתק ידנית", "error"));
              }}
              className="av-btn"
            >
              העתק קישור
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
