"use client";

import { useMemo, useRef, useState } from "react";
import { useToast } from "@/components/ui/Toast";
import {
  BULK_BATCH_SIZE,
  MAX_BULK_ROWS,
  PROBLEM_LABEL_HE,
  parseGuideList,
  toCsv,
  type BulkRow,
  type RowProblem,
} from "@/lib/admin/bulk-guides";

/** The chosen role is higher than the one the existing account has: the account is lifted (the higher permission wins). */
function liftsRole(existing: string | null | undefined, chosen: string): boolean {
  const rank: Record<string, number> = { student: 0, instructor: 1, admin: 2 };
  return (rank[chosen] ?? 0) > (rank[existing ?? ""] ?? 0);
}

type Checked = BulkRow & { exists: boolean; neverSignedIn: boolean; existingRole?: string | null };

type ResultStatus =
  | "created"
  | "created_link_only"
  | "created_email_failed"
  | "reinvited"
  | "reinvited_link_only"
  | "upgraded"
  | "upgraded_link_only"
  | "exists"
  | "invalid"
  | "error";

interface Result {
  line: number;
  name: string;
  email: string;
  status: ResultStatus;
  message?: string;
  inviteLink?: string;
}

const STATUS_LABEL: Record<ResultStatus, string> = {
  created: "נוצר, ההזמנה נשלחה",
  created_link_only: "נוצר, קישור בלבד",
  created_email_failed: "נוצר, המייל נכשל",
  reinvited: "הקישור האישי נשלח שוב",
  reinvited_link_only: "הקישור האישי מוכן",
  upgraded: "ההרשאה הוגדלה ונשלח מייל",
  upgraded_link_only: "ההרשאה הוגדלה, הקישור מוכן",
  exists: "כבר קיים",
  invalid: "לא תקין",
  error: "שגיאה",
};

function download(filename: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const border = { borderColor: "var(--brand-border)" } as const;
const muted = { color: "var(--brand-text-muted)" } as const;

/** Add many instructors or admins at once: paste, check, confirm, results. */
export function BulkAddGuides({ onDone }: { onDone?: () => void }) {
  const { toast } = useToast();
  const [text, setText] = useState("");
  const [rows, setRows] = useState<Checked[] | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [role, setRole] = useState<"instructor" | "admin">("instructor");
  const [thanks, setThanks] = useState(false);
  const [confirmAdmin, setConfirmAdmin] = useState(false);
  const [sendEmail, setSendEmail] = useState(false);
  const [reinviteExisting, setReinviteExisting] = useState(false);
  const [busy, setBusy] = useState<"" | "check" | "create">("");
  const [progress, setProgress] = useState(0);
  const [results, setResults] = useState<Result[]>([]);
  const [fatal, setFatal] = useState("");
  const cancelRef = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const stuck = useMemo(() => (rows ?? []).filter((r) => !r.problem && r.exists && r.neverSignedIn), [rows]);
  const ready = useMemo(
    () =>
      (rows ?? []).filter(
        (r) => !r.problem && (!r.exists || (reinviteExisting && r.neverSignedIn) || liftsRole(r.existingRole, role))
      ),
    [rows, reinviteExisting, role]
  );
  const counts = useMemo(() => {
    const list = rows ?? [];
    const by = (p: RowProblem) => list.filter((r) => r.problem === p).length;
    return {
      ready: ready.length,
      exists: list.filter((r) => !r.problem && r.exists && !liftsRole(r.existingRole, role)).length,
      lifted: list.filter((r) => !r.problem && r.exists && liftsRole(r.existingRole, role)).length,
      duplicate: by("duplicate"),
      invalid: by("invalid_email"),
      missingName: by("missing_name"),
    };
  }, [rows, ready, role]);

  const check = async () => {
    setResults([]);
    setFatal("");
    const parsed = parseGuideList(text);
    setTruncated(parsed.truncated);
    if (parsed.rows.length === 0) {
      setRows(null);
      toast("לא נמצאו שורות להוספה", "error");
      return;
    }
    setBusy("check");
    try {
      const res = await fetch("/api/admin/accounts/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "check", rows: parsed.rows }),
      });
      const body = await res.json();
      if (!res.ok || !body.success) throw new Error(body.error || "הבדיקה נכשלה");
      setRows(
        (body.rows as (BulkRow & { problem: RowProblem | null; exists: boolean; neverSignedIn: boolean; existingRole?: string | null })[]).map((r) => ({
          line: r.line,
          name: r.name,
          email: r.email,
          problem: r.problem ?? undefined,
          exists: r.exists,
          neverSignedIn: Boolean(r.neverSignedIn),
          existingRole: r.existingRole ?? null,
        }))
      );
    } catch (e) {
      toast(e instanceof Error ? e.message : "הבדיקה נכשלה", "error");
    } finally {
      setBusy("");
    }
  };

  const create = async () => {
    if (ready.length === 0) return;
    if (role === "admin" && !confirmAdmin) {
      toast("יצירת מנהלים דורשת סימון אישור", "error");
      return;
    }
    cancelRef.current = false;
    setBusy("create");
    setFatal("");
    setResults([]);
    setProgress(0);
    const all: Result[] = [];
    try {
      for (let i = 0; i < ready.length; i += BULK_BATCH_SIZE) {
        if (cancelRef.current) break;
        const batch = ready.slice(i, i + BULK_BATCH_SIZE).map(({ line, name, email }) => ({ line, name, email }));
        const res = await fetch("/api/admin/accounts/bulk", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "create", rows: batch, role, sendEmail, confirmAdmin, reinviteExisting, thanks }),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok || !body.success) {
          setFatal(
            `${body.error || "הבקשה נכשלה"}. ${all.length} שורות כבר טופלו, ואפשר להמשיך אחרי בדיקה מחדש (חשבונות שנוצרו יסומנו כקיימים).`
          );
          break;
        }
        all.push(...(body.results as Result[]));
        setResults([...all]);
        setProgress(Math.min(ready.length, i + BULK_BATCH_SIZE));
      }
    } catch (e) {
      setFatal(e instanceof Error ? e.message : "שגיאת רשת");
    } finally {
      setBusy("");
      onDone?.();
    }
  };

  const readFile = (file: File | null) => {
    if (!file) return;
    if (file.size > 1_000_000) {
      toast("הקובץ גדול מדי", "error");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setText(String(reader.result ?? ""));
      setRows(null);
      setResults([]);
    };
    reader.readAsText(file, "utf-8");
  };

  const created = results.filter((r) => r.status.startsWith("created") || r.status.startsWith("reinvited") || r.status.startsWith("upgraded"));
  const needLinks = results.filter((r) => r.inviteLink);
  const failed = results.filter((r) => r.status === "error" || r.status === "invalid");

  const reportCsv = () =>
    download(
      "bulk-results.csv",
      toCsv([
        ["שם", "מייל", "סטטוס", "הערה"],
        ...results.map((r) => [r.name, r.email, STATUS_LABEL[r.status], r.message ?? ""]),
      ])
    );
  const failedCsv = () =>
    download("bulk-failed.csv", toCsv([["שם", "מייל"], ...failed.map((r) => [r.name, r.email])]));
  const linksCsv = () =>
    download(
      "bulk-invite-links.csv",
      toCsv([["שם", "מייל", "קישור הזמנה"], ...needLinks.map((r) => [r.name, r.email, r.inviteLink ?? ""])])
    );

  return (
    <section className="rounded-2xl border p-4 space-y-4" style={border}>
      <div>
        <h2 className="font-bold" style={{ color: "var(--brand-text)" }}>
          הוספה מרוכזת של מדריכים ומנהלים
        </h2>
        <p className="text-sm mt-1" style={muted}>
          הדביקו שם מלא ומייל בכל שורה (אפשר מאקסל), או העלו קובץ CSV. עד {MAX_BULK_ROWS} שורות.
        </p>
      </div>

      <textarea
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setRows(null);
          setResults([]);
        }}
        rows={6}
        dir="auto"
        placeholder={"דנה לוי, dana@example.com\nיוסי כהן <yossi@example.org>"}
        className="w-full rounded-lg border p-3 text-sm"
        style={border}
        disabled={busy === "create"}
      />
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="h-10 px-4 rounded-lg border text-sm font-medium"
          style={border}
          disabled={busy !== ""}
        >
          העלאת קובץ CSV
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".csv,.tsv,.txt,text/csv,text/plain"
          className="hidden"
          onChange={(e) => {
            readFile(e.target.files?.[0] ?? null);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          onClick={() => void check()}
          disabled={busy !== "" || text.trim() === ""}
          className="h-10 px-4 rounded-lg text-white text-sm font-semibold disabled:opacity-50"
          style={{ background: "var(--brand-accent)" }}
        >
          {busy === "check" ? "בודק..." : "בדיקת הרשימה"}
        </button>
      </div>

      {rows && (
        <div className="space-y-3">
          {truncated && (
            <p className="text-sm text-red-600">
              הרשימה ארוכה מ-{MAX_BULK_ROWS} שורות. נבדקו {MAX_BULK_ROWS} הראשונות, ואת השאר צריך להדביק בנפרד.
            </p>
          )}
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="px-3 py-1 rounded-full bg-green-100 text-green-900">{counts.ready} יווצרו</span>
            {counts.lifted > 0 && (
              <span className="px-3 py-1 rounded-full bg-blue-100 text-blue-900">
                {counts.lifted} כבר במערכת בהרשאה נמוכה יותר: יועלו להרשאה שבחרתם וישלח להם מייל
              </span>
            )}
            {counts.exists > 0 && (
              <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-900">{counts.exists} כבר במערכת, לא יתווספו שוב</span>
            )}
            {counts.duplicate > 0 && (
              <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-900">{counts.duplicate} כפולים ברשימה</span>
            )}
            {counts.invalid > 0 && (
              <span className="px-3 py-1 rounded-full bg-red-100 text-red-900">{counts.invalid} מייל לא תקין</span>
            )}
            {counts.missingName > 0 && (
              <span className="px-3 py-1 rounded-full bg-red-100 text-red-900">{counts.missingName} חסר שם</span>
            )}
          </div>

          <div className="overflow-x-auto max-h-80 overflow-y-auto rounded-lg border" style={border}>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-right" style={muted}>
                  <th className="p-2 font-normal">שורה</th>
                  <th className="p-2 font-normal">שם</th>
                  <th className="p-2 font-normal">מייל</th>
                  <th className="p-2 font-normal">מצב</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={`${r.line}-${r.email}`} className="border-t" style={border}>
                    <td className="p-2" style={muted}>{r.line}</td>
                    <td className="p-2">{r.name || "—"}</td>
                    <td className="p-2" dir="ltr" style={{ textAlign: "right" }}>{r.email}</td>
                    <td className="p-2">
                      {r.problem ? (
                        <span className="text-red-700">{PROBLEM_LABEL_HE[r.problem]}</span>
                      ) : r.exists && liftsRole(r.existingRole, role) ? (
                        <span className="text-blue-800">כבר במערכת, תוגדל ההרשאה ויישלח מייל</span>
                      ) : r.exists ? (
                        <span className="text-amber-800">
                          כבר במערכת, לא יתווסף
                          {r.neverSignedIn ? " (עוד לא נכנס/ה)" : ""}
                        </span>
                      ) : (
                        <span className="text-green-800">יווצר</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs" style={muted}>
            שורות עם בעיה לא יטופלו. תקנו בתיבת הטקסט ובדקו שוב.
          </p>

          {counts.ready > 0 && (
            <div className="space-y-3 rounded-lg border p-3" style={border}>
              <div className="flex flex-wrap gap-4 text-sm">
                <label className="flex items-center gap-2">
                  <input type="radio" name="bulk-role" checked={role === "instructor"} onChange={() => setRole("instructor")} />
                  מדריכים
                </label>
                <label className="flex items-center gap-2">
                  <input type="radio" name="bulk-role" checked={role === "admin"} onChange={() => setRole("admin")} />
                  מנהלים
                </label>
              </div>
              {role === "admin" && (
                <label className="flex items-start gap-2 text-sm text-red-700">
                  <input type="checkbox" className="mt-1" checked={confirmAdmin} onChange={(e) => setConfirmAdmin(e.target.checked)} />
                  אני מבין שמנהלים רואים ומנהלים את כל המערכת, כולל נרשמים
                </label>
              )}
              {stuck.length > 0 && (
                <label className="flex items-start gap-2 text-sm rounded-lg bg-amber-50 border border-amber-200 p-2">
                  <input type="checkbox" className="mt-1" checked={reinviteExisting} onChange={(e) => setReinviteExisting(e.target.checked)} />
                  <span>
                    {stuck.length} מהרשימה כבר קיימים ועוד לא נכנסו. לשלוח שוב לכל אחד מהם את הקישור האישי?
                    <span className="block text-xs" style={muted}>
                      הקישור זהה לזה שכבר קיבלו, והישנים ימשיכו לעבוד. בלי סימון, הם ידולגו.
                    </span>
                  </span>
                </label>
              )}
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-1" checked={sendEmail} onChange={(e) => setSendEmail(e.target.checked)} />
                <span>
                  לשלוח עכשיו מייל הזמנה לכל אחד ({counts.ready} מיילים)
                  <span className="block text-xs" style={muted}>
                    ללא סימון: נוצרים חשבונות וקישורי הזמנה אישיים להורדה, לשליחה ידנית (למשל בוואטסאפ).
                  </span>
                </span>
              </label>
              {sendEmail && (
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" className="mt-1" checked={thanks} onChange={(e) => setThanks(e.target.checked)} />
                  <span>
                    נוסח &quot;תודה על ההרשמה&quot;
                    <span className="block text-xs" style={muted}>
                      למי שניסו להירשם ולא הצליחו: תודה, התנצלות על התקלה וקישור אישי.
                    </span>
                  </span>
                </label>
              )}
              <div className="flex flex-wrap gap-2 items-center">
                <button
                  type="button"
                  onClick={() => void create()}
                  disabled={busy !== "" || (role === "admin" && !confirmAdmin)}
                  className="h-10 px-4 rounded-lg text-white text-sm font-semibold disabled:opacity-50"
                  style={{ background: "var(--brand-accent)" }}
                >
                  {busy === "create"
                    ? "יוצר..."
                    : sendEmail
                      ? `צור ${counts.ready} חשבונות ושלח הזמנות`
                      : `צור ${counts.ready} חשבונות (בלי לשלוח מיילים)`}
                </button>
                {busy === "create" && (
                  <button
                    type="button"
                    onClick={() => {
                      cancelRef.current = true;
                    }}
                    className="h-10 px-4 rounded-lg border text-sm"
                    style={border}
                  >
                    עצירה אחרי הקבוצה הנוכחית
                  </button>
                )}
              </div>
              {busy === "create" && (
                <div>
                  <div className="h-2 rounded-full overflow-hidden" style={{ background: "var(--brand-border)" }}>
                    <div className="h-full" style={{ width: `${(progress / ready.length) * 100}%`, background: "var(--brand-accent)" }} />
                  </div>
                  <p className="text-xs mt-1" style={muted}>
                    טופלו {progress} מתוך {ready.length}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {fatal && <p className="text-sm text-red-600">{fatal}</p>}

      {results.length > 0 && (
        <div className="space-y-3">
          <h3 className="font-semibold text-sm">תוצאות</h3>
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="px-3 py-1 rounded-full bg-green-100 text-green-900">{created.length} נוצרו</span>
            {results.some((r) => r.status === "exists") && (
              <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-900">
                {results.filter((r) => r.status === "exists").length} כבר היו קיימים
              </span>
            )}
            {failed.length > 0 && (
              <span className="px-3 py-1 rounded-full bg-red-100 text-red-900">{failed.length} נכשלו</span>
            )}
            {results.some((r) => r.status === "created_email_failed") && (
              <span className="px-3 py-1 rounded-full bg-red-100 text-red-900">
                {results.filter((r) => r.status === "created_email_failed").length} מיילים לא נשלחו
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={reportCsv} className="h-9 px-3 rounded-lg border text-sm" style={border}>
              הורדת דוח תוצאות (CSV)
            </button>
            {failed.length > 0 && (
              <button type="button" onClick={failedCsv} className="h-9 px-3 rounded-lg border text-sm" style={border}>
                הורדת שורות שנכשלו
              </button>
            )}
            {needLinks.length > 0 && (
              <button type="button" onClick={linksCsv} className="h-9 px-3 rounded-lg border text-sm" style={border}>
                הורדת קישורי הזמנה ({needLinks.length})
              </button>
            )}
          </div>
          {needLinks.length > 0 && (
            <p className="text-xs" style={muted}>
              קישורי ההזמנה אישיים וחד-פעמיים, ותקפים לזמן מוגבל. הם לא נשמרים במערכת ולא יוצגו שוב, אז הורידו את הקובץ עכשיו ושמרו אותו במקום מאובטח.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
