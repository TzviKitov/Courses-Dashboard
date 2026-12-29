"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useMemo, useState, useTransition } from "react";
import type {
  RegistrationAttachmentRow,
  RegistrationRow,
} from "@/lib/supabase/types";
import { NotesGuidance } from "@/components/privacy/NotesGuidance";
import {
  ManagementRecordCard,
  RecordMeta,
  ResponsiveRecords,
} from "@/components/dashboard/ResponsiveRecords";
import { useToast } from "@/components/ui/Toast";
import { splitAnswers, type CustomQuestion } from "@/lib/landings/custom-questions";
import { ManualRegistrantForm } from "@/components/dashboard/ManualRegistrantForm";

interface RegistrantsTableProps {
  landingId: string;
  title: string;
  items: RegistrationRow[];
  attachments: RegistrationAttachmentRow[];
  windows: { form1: boolean; form2: boolean; form3: boolean };
  dueDates: { form1: string | null; form2: string | null; form3: string | null };
  canViewNotes?: boolean;
  /** Interview time per registration id, from the interview calendar. */
  interviews?: Record<string, string>;
  /** The activity's own questions: each gets its own column. */
  questions?: CustomQuestion[];
}

export function RegistrantsTable({
  landingId,
  title,
  items,
  attachments,
  windows,
  dueDates,
  canViewNotes = false,
  interviews = {},
  questions = [],
}: RegistrantsTableProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});

  const { active, cancelled } = useMemo(() => {
    const a: RegistrationRow[] = [];
    const c: RegistrationRow[] = [];
    for (const row of items) {
      if (row.cancelled_at) c.push(row);
      else a.push(row);
    }
    return { active: a, cancelled: c };
  }, [items]);

  const attsByReg = useMemo(() => {
    const map = new Map<string, RegistrationAttachmentRow[]>();
    for (const att of attachments) {
      const list = map.get(att.registration_id) ?? [];
      list.push(att);
      map.set(att.registration_id, list);
    }
    return map;
  }, [attachments]);

  const saveNotes = (id: string) => {
    const value = notesDraft[id];
    if (value === undefined) return;
    startTransition(async () => {
      const r = await fetch(`/api/landings/${landingId}/registrations`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, instructor_notes: value }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        toast(data.error || "שגיאה בשמירה", "error");
        return;
      }
      toast("ההערה נשמרה", "success");
      router.refresh();
    });
  };

  const downloadAttachment = async (
    landing: string,
    regId: string,
    attachmentId: string,
    fileName: string
  ) => {
    const r = await fetch(
      `/api/landings/${landing}/registrations/${regId}/attachments?attachmentId=${attachmentId}`
    );
    const data = await r.json().catch(() => ({}));
    if (!r.ok || !data.url) {
      toast(data.error || "ההורדה נכשלה", "error");
      return;
    }
    const a = document.createElement("a");
    a.href = data.url;
    a.download = fileName;
    a.rel = "noopener";
    a.target = "_blank";
    a.click();
  };

  const cancelReg = (id: string) => {
    const reason = window.prompt("סיבת ביטול ההרשמה (חובה):");
    if (reason === null) return;
    if (!reason.trim()) {
      toast("חובה למלא סיבת ביטול", "error");
      return;
    }
    startTransition(async () => {
      const r = await fetch(`/api/landings/${landingId}/registrations`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id,
          cancel: true,
          cancellation_reason: reason.trim(),
        }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        toast(data.error || "שגיאה בביטול", "error");
        return;
      }
      toast("ההרשמה בוטלה", "success");
      router.refresh();
    });
  };

  const filesOf = (rowId: string) => attsByReg.get(rowId) ?? [];

  // The stored notes, split into one answer per question and the rest (interview time, free notes).
  const answersOf = (row: RegistrationRow) => {
    const { byId, rest } = splitAnswers(questions, row.notes);
    const interview = interviews[row.id];
    const other = interview ? rest.split("\n").filter((l) => !l.startsWith("ראיון: ")).join("\n") : rest;
    return { byId, rest: [interview, other].filter(Boolean).join("\n") };
  };

  return (
    <div className="space-y-6">
      <ManualRegistrantForm landingId={landingId} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold" style={{ color: "var(--brand-text)" }}>
            {title || "נרשמים"}
          </h2>
          <p className="text-xs mt-1" style={{ color: "var(--brand-text-muted)" }}>
            {active.length} פעילים · {cancelled.length} מבוטלים
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <FormLink
            href={`/dashboard/my/${landingId}/forms/1`}
            label="טופס 1 — קבלה"
            open={windows.form1}
            due={dueDates.form1}
          />
          <FormLink
            href={`/dashboard/my/${landingId}/forms/2`}
            label="טופס 2 — סיום"
            open={windows.form2}
            due={dueDates.form2}
          />
          <FormLink
            href={`/dashboard/my/${landingId}/forms/3`}
            label="טופס 3 — השמה"
            open={windows.form3}
            due={dueDates.form3}
          />
          <a
            href={`/api/landings/${landingId}/registrations?format=csv`}
            className="px-3 py-1.5 text-xs font-medium rounded-md border hover-nudge"
            style={{ borderColor: "var(--brand-border)", color: "var(--brand-accent)" }}
          >
            ייצוא CSV
          </a>
          <Link
            href="/dashboard/my"
            className="px-3 py-1.5 text-xs font-medium rounded-md border hover-nudge"
            style={{ borderColor: "var(--brand-border)", color: "var(--brand-text-muted)" }}
          >
            חזרה
          </Link>
        </div>
      </div>

      {canViewNotes && <NotesGuidance />}

      <Section title="נרשמים פעילים">
        {active.length === 0 ? (
          <Empty>אין נרשמים עדיין.</Empty>
        ) : (
          <ResponsiveRecords
            cards={active.map((row) => (
              <ManagementRecordCard
                key={row.id}
                title={
                  row.user_id ? (
                    <Link
                      href={`/dashboard/my/learners/${row.user_id}`}
                      className="underline hover-wiggle"
                      style={{ color: "var(--brand-accent)" }}
                    >
                      {row.full_name}
                    </Link>
                  ) : (
                    row.full_name
                  )
                }
                actions={
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => cancelReg(row.id)}
                    className="text-xs underline disabled:opacity-50 hover-wiggle"
                    style={{ color: "#c43030" }}
                  >
                    בטל הרשמה
                  </button>
                }
              >
                <RecordMeta
                  items={[
                    { label: "טלפון", value: <span dir="ltr">{row.phone}</span> },
                    { label: "אימייל", value: row.email || "—" },
                    { label: "הפניה", value: row.referral || "—" },
                    ...questions.map((q) => ({ label: q.label, value: answersOf(row).byId[q.id] || "—" })),
                    { label: "ראיון / הערות", value: answersOf(row).rest || "—" },
                    {
                      label: "קבלה",
                      value: (
                        <StatusCell
                          value={labelAcceptance(row.acceptance_status)}
                          locked={!windows.form1}
                          due={dueDates.form1}
                        />
                      ),
                    },
                    {
                      label: "סיום",
                      value: (
                        <StatusCell
                          value={labelCompletion(row.completion_status)}
                          locked={!windows.form2}
                          due={dueDates.form2}
                        />
                      ),
                    },
                    {
                      label: "השמה",
                      value: (
                        <StatusCell
                          value={labelPlacement(
                            row.placement_status,
                            row.placement_where
                          )}
                          locked={!windows.form3}
                          due={dueDates.form3}
                        />
                      ),
                    },
                  ]}
                />
                {canViewNotes ? (
                  <NotesEditor
                    defaultValue={row.instructor_notes ?? ""}
                    draft={notesDraft[row.id]}
                    pending={isPending}
                    onDraft={(value) =>
                      setNotesDraft((prev) => ({ ...prev, [row.id]: value }))
                    }
                    onSave={() => saveNotes(row.id)}
                  />
                ) : null}
                <FilesList
                  files={filesOf(row.id)}
                  onDownload={(att) =>
                    void downloadAttachment(landingId, row.id, att.id, att.file_name)
                  }
                />
              </ManagementRecordCard>
            ))}
            table={
              <div className="overflow-x-auto">
                <table className="w-full text-sm min-w-[1100px]">
                  <thead style={{ background: "var(--brand-accent-soft)" }}>
                    <tr>
                      <Th>שם</Th>
                      <Th>טלפון</Th>
                      <Th>אימייל</Th>
                      <Th>הפניה</Th>
                      {questions.map((q) => (
                        <Th key={q.id}>{q.label}</Th>
                      ))}
                      <Th>ראיון / הערות</Th>
                      <Th>הערות מדריך</Th>
                      <Th>קבלה</Th>
                      <Th>סיום</Th>
                      <Th>השמה</Th>
                      <Th>קבצים</Th>
                      <Th>פעולות</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {active.map((row) => (
                      <tr
                        key={row.id}
                        className="border-t"
                        style={{ borderColor: "var(--brand-border)" }}
                      >
                        <Td>
                          {row.user_id ? (
                            <Link
                              href={`/dashboard/my/learners/${row.user_id}`}
                              className="underline hover-wiggle"
                              style={{ color: "var(--brand-accent)" }}
                            >
                              {row.full_name}
                            </Link>
                          ) : (
                            row.full_name
                          )}
                        </Td>
                        <Td>{row.phone}</Td>
                        <Td>{row.email || "—"}</Td>
                        <Td>{row.referral || "—"}</Td>
                        {questions.map((q) => (
                          <Td key={q.id} className="min-w-[110px] max-w-[220px]">
                            {answersOf(row).byId[q.id] || "—"}
                          </Td>
                        ))}
                        <Td className="max-w-[180px] truncate" title={answersOf(row).rest}>
                          {answersOf(row).rest || "—"}
                        </Td>
                        <Td>
                          {canViewNotes ? (
                            <NotesEditor
                              defaultValue={row.instructor_notes ?? ""}
                              draft={notesDraft[row.id]}
                              pending={isPending}
                              onDraft={(value) =>
                                setNotesDraft((prev) => ({
                                  ...prev,
                                  [row.id]: value,
                                }))
                              }
                              onSave={() => saveNotes(row.id)}
                            />
                          ) : (
                            "—"
                          )}
                        </Td>
                        <Td>
                          <StatusCell
                            value={labelAcceptance(row.acceptance_status)}
                            locked={!windows.form1}
                            due={dueDates.form1}
                          />
                        </Td>
                        <Td>
                          <StatusCell
                            value={labelCompletion(row.completion_status)}
                            locked={!windows.form2}
                            due={dueDates.form2}
                          />
                        </Td>
                        <Td>
                          <StatusCell
                            value={labelPlacement(
                              row.placement_status,
                              row.placement_where
                            )}
                            locked={!windows.form3}
                            due={dueDates.form3}
                          />
                        </Td>
                        <Td>
                          <FilesList
                            files={filesOf(row.id)}
                            onDownload={(att) =>
                              void downloadAttachment(
                                landingId,
                                row.id,
                                att.id,
                                att.file_name
                              )
                            }
                          />
                        </Td>
                        <Td>
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => cancelReg(row.id)}
                            className="text-xs underline disabled:opacity-50 hover-wiggle"
                            style={{ color: "#c43030" }}
                          >
                            בטל הרשמה
                          </button>
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            }
          />
        )}
      </Section>

      {cancelled.length > 0 && (
        <Section title="מבוטלים (לתיעוד)">
          <ResponsiveRecords
            cards={cancelled.map((row) => (
              <ManagementRecordCard
                key={row.id}
                title={<span className="line-through">{row.full_name}</span>}
              >
                <RecordMeta
                  items={[
                    { label: "טלפון", value: <span dir="ltr">{row.phone}</span> },
                    {
                      label: "סיבת ביטול",
                      value: row.cancellation_reason || row.instructor_notes || "—",
                    },
                    {
                      label: "תאריך ביטול",
                      value: row.cancelled_at?.slice(0, 10) || "—",
                    },
                  ]}
                />
              </ManagementRecordCard>
            ))}
            table={
              <div className="overflow-x-auto">
                <table className="w-full text-sm opacity-60">
                  <thead>
                    <tr>
                      <Th>שם</Th>
                      <Th>טלפון</Th>
                      <Th>סיבת ביטול</Th>
                      <Th>תאריך ביטול</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {cancelled.map((row) => (
                      <tr
                        key={row.id}
                        className="border-t"
                        style={{
                          borderColor: "var(--brand-border)",
                          background: "#f3f3f3",
                        }}
                      >
                        <Td>
                          <span className="line-through">{row.full_name}</span>
                        </Td>
                        <Td>{row.phone}</Td>
                        <Td>
                          {row.cancellation_reason || row.instructor_notes || "—"}
                        </Td>
                        <Td>{row.cancelled_at?.slice(0, 10) || "—"}</Td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            }
          />
        </Section>
      )}
    </div>
  );
}

function NotesEditor({
  defaultValue,
  draft,
  pending,
  onDraft,
  onSave,
}: {
  defaultValue: string;
  draft: string | undefined;
  pending: boolean;
  onDraft: (value: string) => void;
  onSave: () => void;
}) {
  const fieldId = useId();
  return (
    <div className="flex flex-col gap-1 min-w-[160px]">
      <label className="sr-only" htmlFor={fieldId}>
        הערות מדריך
      </label>
      <textarea
        id={fieldId}
        className="text-xs border rounded p-1 w-full"
        rows={2}
        maxLength={2000}
        defaultValue={defaultValue}
        onChange={(e) => onDraft(e.target.value)}
        style={{
          borderColor: "var(--brand-border)",
          background: "var(--brand-surface)",
        }}
      />
      <button
        type="button"
        disabled={pending || draft === undefined}
        onClick={onSave}
        className="text-[11px] underline disabled:opacity-40 self-start hover-wiggle"
        style={{ color: "var(--brand-accent)" }}
      >
        שמור הערות
      </button>
    </div>
  );
}

function FilesList({
  files,
  onDownload,
}: {
  files: RegistrationAttachmentRow[];
  onDownload: (att: RegistrationAttachmentRow) => void;
}) {
  if (files.length === 0) return null;
  return (
    <div className="flex flex-col gap-1">
      {files.map((att) => (
        <button
          key={att.id}
          type="button"
          className="block text-[11px] underline text-right"
          style={{ color: "var(--brand-accent)" }}
          onClick={() => onDownload(att)}
        >
          {att.file_name}
        </button>
      ))}
    </div>
  );
}

function FormLink({
  href,
  label,
  open,
  due,
}: {
  href: string;
  label: string;
  open: boolean;
  due: string | null;
}) {
  if (!open) {
    return (
      <span
        className="px-3 py-1.5 text-xs rounded-md border opacity-50 cursor-not-allowed"
        style={{ borderColor: "var(--brand-border)", color: "var(--brand-text-muted)" }}
        title={due ? `זמין מ-${due}` : "אין תאריך"}
      >
        {label} (נעול)
      </span>
    );
  }
  return (
    <Link
      href={href}
      className="px-3 py-1.5 text-xs font-medium rounded-md text-white hover-nudge"
      style={{ background: "var(--brand-accent)" }}
    >
      {label}
    </Link>
  );
}

function StatusCell({
  value,
  locked,
  due,
}: {
  value: string;
  locked: boolean;
  due: string | null;
}) {
  return (
    <span
      className={`text-xs ${locked ? "opacity-40" : ""}`}
      title={locked ? (due ? `מילוי מ-${due}` : "עדיין לא זמין") : undefined}
    >
      {value}
      {locked ? " 🔒" : ""}
    </span>
  );
}

function labelAcceptance(v: RegistrationRow["acceptance_status"]) {
  if (v === "accepted") return "התקבל";
  if (v === "rejected") return "לא התקבל";
  return "—";
}

function labelCompletion(v: RegistrationRow["completion_status"]) {
  if (v === "completed") return "סיים";
  if (v === "dropped") return "נשר";
  return "—";
}

function labelPlacement(status: boolean | null, where: string | null) {
  if (status === true) return where ? `כן — ${where}` : "כן";
  if (status === false) return "לא";
  return "—";
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section
      className="rounded-2xl border overflow-hidden"
      style={{
        background: "var(--brand-surface)",
        borderColor: "var(--brand-border)",
      }}
    >
      <div
        className="px-4 py-2 text-xs font-semibold border-b"
        style={{
          borderColor: "var(--brand-border)",
          color: "var(--brand-accent)",
          background: "var(--brand-accent-soft)",
        }}
      >
        {title}
      </div>
      <div className="p-2">{children}</div>
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <p className="p-6 text-center text-sm" style={{ color: "var(--brand-text-muted)" }}>
      {children}
    </p>
  );
}

function Th({ children }: { children: React.ReactNode }) {
  return (
    <th
      className="p-2 text-right text-[11px] font-semibold whitespace-nowrap"
      style={{ color: "var(--brand-accent)" }}
    >
      {children}
    </th>
  );
}

function Td({
  children,
  className = "",
  title,
}: {
  children: React.ReactNode;
  className?: string;
  title?: string;
}) {
  return (
    <td
      className={`p-2 align-top ${className}`}
      style={{ color: "var(--brand-text)" }}
      title={title}
    >
      {children}
    </td>
  );
}
