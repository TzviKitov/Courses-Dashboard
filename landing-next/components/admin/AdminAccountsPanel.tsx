"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { ProfileRow } from "@/lib/auth/types";
import {
  accountKindLabelHe,
  roleLabelHe,
  statusLabelHe,
} from "@/lib/auth/types";
import {
  ManagementRecordCard,
  RecordMeta,
  ResponsiveRecords,
} from "@/components/dashboard/ResponsiveRecords";
import { useToast } from "@/components/ui/Toast";
import { Switch } from "@/components/ui/Switch";
import { BulkAddGuides } from "./BulkAddGuides";

interface AccountRow extends ProfileRow {
  email: string | null;
  landingsCount: number;
}

interface AllowlistRow {
  email: string;
  note: string | null;
}

export function AdminAccountsPanel() {
  const { toast } = useToast();
  const [items, setItems] = useState<AccountRow[]>([]);
  const [allowlist, setAllowlist] = useState<AllowlistRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteName, setInviteName] = useState("");
  const [invitePhone, setInvitePhone] = useState("");
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [allowEmail, setAllowEmail] = useState("");
  const [extraEmails, setExtraEmails] = useState<Record<string, string>>({});

  const load = useCallback(async (silent = false) => {
    // A silent refresh keeps the panel (and the bulk results on it) on screen.
    if (!silent) setLoading(true);
    setError(null);
    try {
      const [accRes, alRes] = await Promise.all([
        fetch("/api/admin/accounts"),
        fetch("/api/admin/allowlist"),
      ]);
      const acc = await accRes.json();
      const al = await alRes.json();
      if (!accRes.ok) throw new Error(acc.error || "שגיאה");
      if (!alRes.ok) throw new Error(al.error || "שגיאה");
      setItems(acc.items ?? []);
      setAllowlist(al.items ?? []);
    } catch (e) {
      if (!silent) setError(e instanceof Error ? e.message : "שגיאה");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const sortedItems = useMemo(() => {
    const rank = (row: AccountRow) => {
      if (row.role === "instructor" && row.status === "pending") return 0;
      if (row.status === "pending") return 1;
      if (row.role === "student") return 3;
      return 2;
    };
    return [...items].sort((a, b) => rank(a) - rank(b));
  }, [items]);

  const act = async (
    id: string,
    action: string,
    extra?: Record<string, unknown>
  ) => {
    const res = await fetch(`/api/admin/accounts/${id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...extra }),
    });
    const body = await res.json();
    if (!res.ok) {
      toast(body.error || "שגיאה", "error");
      return;
    }
    if (action !== "patch_caps") {
      toast(body.warning || "עודכן", body.warning ? "error" : "success");
    }
    await load();
  };

  const invite = async () => {
    const res = await fetch("/api/admin/accounts/invite", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: inviteEmail,
        displayName: inviteName,
        phone: invitePhone.trim() || undefined,
        role: "instructor",
      }),
    });
    const body = await res.json();
    if (!res.ok) {
      toast(body.error || "שגיאה", "error");
      return;
    }
    setInviteEmail("");
    setInviteName("");
    setInvitePhone("");
    setInviteLink(typeof body.inviteLink === "string" ? body.inviteLink : null);
    toast(body.warning || "ההזמנה נשלחה", body.warning ? "error" : "success");
    await load();
  };

  const addAllow = async () => {
    const res = await fetch("/api/admin/allowlist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: allowEmail }),
    });
    const body = await res.json();
    if (!res.ok) {
      toast(body.error || "שגיאה", "error");
      return;
    }
    setAllowEmail("");
    toast("נוסף לרשימה", "success");
    await load();
  };

  const removeAllow = async (email: string) => {
    const res = await fetch(
      `/api/admin/allowlist?email=${encodeURIComponent(email)}`,
      { method: "DELETE" }
    );
    if (!res.ok) {
      const body = await res.json();
      toast(body.error || "שגיאה", "error");
      return;
    }
    toast("הוסר מהרשימה", "success");
    await load();
  };

  if (loading) {
    return <p className="text-sm" style={{ color: "var(--brand-text-muted)" }}>טוען...</p>;
  }
  if (error) {
    return <p className="text-sm text-red-600">{error}</p>;
  }

  return (
    <div className="space-y-10">
      <section className="rounded-2xl border p-4" style={{ borderColor: "var(--brand-border)" }}>
        <h2 className="font-bold mb-3" style={{ color: "var(--brand-text)" }}>
          הזמנת מדריך חדש
        </h2>
        <div className="flex flex-wrap gap-2">
          <input
            placeholder="שם לתצוגה"
            value={inviteName}
            onChange={(e) => setInviteName(e.target.value)}
            className="h-10 px-3 rounded-lg border text-sm"
            style={{ borderColor: "var(--brand-border)" }}
          />
          <input
            placeholder="email@example.com"
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            className="h-10 px-3 rounded-lg border text-sm"
            style={{ borderColor: "var(--brand-border)" }}
            dir="ltr"
          />
          <input
            placeholder="נייד (05…)"
            value={invitePhone}
            onChange={(e) => setInvitePhone(e.target.value)}
            className="h-10 px-3 rounded-lg border text-sm"
            style={{ borderColor: "var(--brand-border)" }}
            dir="ltr"
          />
          <button
            type="button"
            onClick={() => void invite()}
            className="h-10 px-4 rounded-lg text-white text-sm font-semibold"
            style={{ background: "var(--brand-accent)" }}
          >
            שלח הזמנה
          </button>
        </div>
        {inviteLink && (
          <div className="mt-3 space-y-2">
            <p className="text-sm" style={{ color: "var(--brand-text-muted)" }}>
              אם המייל לא הגיע (למשל נחסם בדואר העירוני), אפשר לשלוח את הקישור
              ישירות בוואטסאפ. הקישור אישי, חד-פעמי, ותקף לזמן מוגבל.
            </p>
            <div className="flex flex-wrap gap-2">
              <input
                readOnly
                value={inviteLink}
                dir="ltr"
                onFocus={(e) => e.currentTarget.select()}
                className="h-10 px-3 rounded-lg border text-xs flex-1 min-w-[240px]"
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
                className="h-10 px-4 rounded-lg border text-sm font-semibold"
                style={{ borderColor: "var(--brand-border)" }}
              >
                העתק קישור
              </button>
            </div>
          </div>
        )}
      </section>

      <BulkAddGuides onDone={() => void load(true)} />

      <section className="rounded-2xl border p-4" style={{ borderColor: "var(--brand-border)" }}>
        <h2 className="font-bold mb-3" style={{ color: "var(--brand-text)" }}>
          Allowlist Microsoft (אגף)
        </h2>
        <div className="flex flex-wrap gap-2 mb-3">
          <input
            placeholder="email@org.com"
            value={allowEmail}
            onChange={(e) => setAllowEmail(e.target.value)}
            className="h-10 px-3 rounded-lg border text-sm"
            style={{ borderColor: "var(--brand-border)" }}
            dir="ltr"
          />
          <button
            type="button"
            onClick={() => void addAllow()}
            className="h-10 px-4 rounded-lg border text-sm font-medium"
            style={{ borderColor: "var(--brand-border)" }}
          >
            הוסף
          </button>
        </div>
        <ul className="text-sm space-y-1">
          {allowlist.length === 0 && (
            <li style={{ color: "var(--brand-text-muted)" }}>אין מיילים ברשימה</li>
          )}
          {allowlist.map((row) => (
            <li key={row.email} className="flex items-center justify-between gap-2">
              <span dir="ltr">{row.email}</span>
              <button
                type="button"
                className="text-xs text-red-600"
                onClick={() => void removeAllow(row.email)}
              >
                הסר
              </button>
            </li>
          ))}
        </ul>
      </section>

      <ResponsiveRecords
        cards={sortedItems.map((row) => {
          const isPendingInstructor =
            row.role === "instructor" && row.status === "pending";
          return (
            <ManagementRecordCard
              key={row.id}
              title={row.display_name || "—"}
              subtitle={
                isPendingInstructor
                  ? "בקשת מדריך ממתינה"
                  : row.role === "student"
                    ? "נרשם לקורס / חשבון נער"
                    : undefined
              }
              badge={<AccountStatusBadge row={row} />}
              actions={
                <AccountActions
                  row={row}
                  extraEmail={extraEmails[row.id] || ""}
                  onExtraEmail={(value) =>
                    setExtraEmails((m) => ({ ...m, [row.id]: value }))
                  }
                  act={act}
                />
              }
            >
              <RecordMeta
                items={[
                  { label: "אימייל", value: <span dir="ltr">{row.email || "—"}</span> },
                  { label: "תפקיד", value: roleLabelHe(row.role) },
                  { label: "קורסים", value: row.landingsCount },
                  {
                    label: "גישת נערים",
                    value: row.can_view_all_learners ? (
                      "מאושר"
                    ) : row.requested_all_learners_at ? (
                      <span className="text-amber-700">מבקש</span>
                    ) : (
                      "—"
                    ),
                  },
                ]}
              />
              <AccountCaps row={row} act={act} />
            </ManagementRecordCard>
          );
        })}
        table={
      <section className="overflow-x-auto rounded-2xl border" style={{ borderColor: "var(--brand-border)" }}>
        <table className="w-full text-sm" style={{ background: "var(--brand-surface)" }}>
          <thead style={{ background: "var(--brand-accent-soft)" }}>
            <tr>
              <Th>שם</Th>
              <Th>אימייל</Th>
              <Th>תפקיד</Th>
              <Th>סטטוס</Th>
              <Th>קורסים</Th>
              <Th>גישת נערים</Th>
              <Th>הרשאות</Th>
              <Th>פעולות</Th>
            </tr>
          </thead>
          <tbody>
            {sortedItems.map((row) => {
              const isPendingInstructor =
                row.role === "instructor" && row.status === "pending";
              const isStudent = row.role === "student";
              return (
              <tr
                key={row.id}
                className="border-t align-top"
                style={{
                  borderColor: "var(--brand-border)",
                  background: isPendingInstructor ? "#fff7ed" : undefined,
                }}
              >
                <td className="p-3">
                  <div className="font-medium">{row.display_name || "—"}</div>
                  {isPendingInstructor && (
                    <div className="text-[11px] font-semibold mt-0.5" style={{ color: "#b45309" }}>
                      בקשת מדריך ממתינה
                    </div>
                  )}
                  {isStudent && (
                    <div className="text-[11px] mt-0.5" style={{ color: "var(--brand-text-muted)" }}>
                      נרשם לקורס / חשבון נער
                    </div>
                  )}
                </td>
                <td className="p-3" dir="ltr">
                  {row.email || "—"}
                </td>
                <td className="p-3">{roleLabelHe(row.role)}</td>
                <td className="p-3">
                  <AccountStatusBadge row={row} />
                </td>
                <td className="p-3 tabular-nums">{row.landingsCount}</td>
                <td className="p-3">
                  {row.can_view_all_learners ? (
                    "מאושר"
                  ) : row.requested_all_learners_at ? (
                    <span className="text-amber-700">מבקש</span>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="p-3 text-xs space-y-1">
                  <AccountCaps row={row} act={act} />
                </td>
                <td className="p-3">
                  <AccountActions
                    row={row}
                    extraEmail={extraEmails[row.id] || ""}
                    onExtraEmail={(value) =>
                      setExtraEmails((m) => ({ ...m, [row.id]: value }))
                    }
                    act={act}
                  />
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
      </section>
        }
      />
    </div>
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

function AccountStatusBadge({ row }: { row: AccountRow }) {
  const isPendingInstructor = row.role === "instructor" && row.status === "pending";
  return (
    <span
      className="inline-block text-xs font-semibold px-2 py-0.5 rounded shrink-0"
      style={
        isPendingInstructor
          ? { background: "#ffedd5", color: "#9a3412" }
          : row.status === "active"
            ? { background: "#ecfdf5", color: "#047857" }
            : { background: "#f3f4f6", color: "#4b5563" }
      }
    >
      {isPendingInstructor
        ? accountKindLabelHe(row.role, row.status)
        : statusLabelHe(row.status)}
    </span>
  );
}

function AccountCaps({
  row,
  act,
}: {
  row: AccountRow;
  act: (id: string, action: string, extra?: Record<string, unknown>) => Promise<void>;
}) {
  if (row.role === "student") return null;
  return (
    <div className="text-xs space-y-1">
      <div className="flex items-center justify-between gap-2">
        <span>ייצוא CSV</span>
        <Switch
          label="ייצוא CSV"
          showState={false}
          checked={row.can_export_registrants !== false}
          onChange={(checked) => void act(row.id, "patch_caps", {
              can_export_registrants: checked,
              can_view_sensitive_notes: Boolean(row.can_view_sensitive_notes),
              can_export_sensitive_notes: Boolean(row.can_export_sensitive_notes),
            })}
        />
      </div>
      <div className="flex items-center justify-between gap-2">
        <span>צפייה בהערות</span>
        <Switch
          label="צפייה בהערות"
          showState={false}
          checked={Boolean(row.can_view_sensitive_notes)}
          onChange={(checked) => void act(row.id, "patch_caps", {
              can_export_registrants: row.can_export_registrants !== false,
              can_view_sensitive_notes: checked,
              can_export_sensitive_notes: Boolean(row.can_export_sensitive_notes),
            })}
        />
      </div>
      <div className="flex items-center justify-between gap-2">
        <span>ייצוא הערות</span>
        <Switch
          label="ייצוא הערות"
          showState={false}
          checked={Boolean(row.can_export_sensitive_notes)}
          onChange={(checked) => void act(row.id, "patch_caps", {
              can_export_registrants: row.can_export_registrants !== false,
              can_view_sensitive_notes: Boolean(row.can_view_sensitive_notes),
              can_export_sensitive_notes: checked,
            })}
        />
      </div>
    </div>
  );
}

function AccountActions({
  row,
  extraEmail,
  onExtraEmail,
  act,
}: {
  row: AccountRow;
  extraEmail: string;
  onExtraEmail: (value: string) => void;
  act: (id: string, action: string, extra?: Record<string, unknown>) => Promise<void>;
}) {
  const isPendingInstructor = row.role === "instructor" && row.status === "pending";
  return (
    <div className="flex flex-col gap-1 min-w-[180px]">
      {isPendingInstructor && (
        <>
          <input
            placeholder="מייל נוסף לאישור (אופציונלי)"
            value={extraEmail}
            onChange={(e) => onExtraEmail(e.target.value)}
            className="h-8 px-2 rounded border text-xs"
            style={{ borderColor: "var(--brand-border)" }}
            dir="ltr"
          />
          <button
            type="button"
            className="text-xs font-semibold text-right"
            style={{ color: "var(--brand-accent)" }}
            onClick={() =>
              void act(row.id, "approve", {
                extraEmail,
              })
            }
          >
            אשר הרשמה
          </button>
        </>
      )}
      {row.requested_all_learners_at && !row.can_view_all_learners && (
        <>
          <button
            type="button"
            className="text-xs text-right"
            style={{ color: "var(--brand-accent)" }}
            onClick={() => void act(row.id, "grant_learners_access")}
          >
            אשר גישת נערים
          </button>
          <button
            type="button"
            className="text-xs text-right text-red-600"
            onClick={() => void act(row.id, "deny_learners_access")}
          >
            דחה בקשה
          </button>
        </>
      )}
      {row.role !== "admin" && row.status === "active" && (
        <button
          type="button"
          className="text-xs text-right"
          onClick={() => void act(row.id, "make_admin")}
        >
          הפוך למנהל
        </button>
      )}
      {row.status === "active" && (
        <button
          type="button"
          className="text-xs text-right"
          onClick={() => void act(row.id, "disable")}
        >
          השבת
        </button>
      )}
      {row.status === "disabled" && (
        <button
          type="button"
          className="text-xs text-right"
          onClick={() => void act(row.id, "enable")}
        >
          הפעל
        </button>
      )}
      <button
        type="button"
        className="text-xs text-right text-red-600"
        onClick={() => {
          if (confirm("למחוק משתמש? הקורסים יועברו אליך כמנהל.")) {
            void act(row.id, "delete");
          }
        }}
      >
        מחק
      </button>
    </div>
  );
}
