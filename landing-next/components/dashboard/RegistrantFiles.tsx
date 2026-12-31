"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useToast } from "@/components/ui/Toast";
import { hebrewError } from "@/lib/client/hebrew-error";
import { shrinkForUpload } from "@/lib/images/shrink";
import type { RegistrationAttachmentRow } from "@/lib/supabase/types";

/**
 * The files of one registrant (a parent's approval, the organisation's own forms, anything):
 * add at any stage of the activity, download when needed, remove by mistake.
 */
export function RegistrantFiles({
  landingId,
  regId,
  name,
  files,
  readOnly = false,
}: {
  landingId: string;
  regId: string;
  name: string;
  files: RegistrationAttachmentRow[];
  readOnly?: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const url = `/api/landings/${landingId}/registrations/${regId}/attachments`;

  const run = async (work: () => Promise<void>, failed: string) => {
    setBusy(true);
    try {
      await work();
    } catch (error) {
      toast(hebrewError(error, failed), "error");
    } finally {
      setBusy(false);
    }
  };

  const request = async (target: string, init?: RequestInit) => {
    const response = await fetch(target, init);
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "");
    return data as { url?: string };
  };

  const upload = (file: File) =>
    run(async () => {
      const body = new FormData();
      body.append("file", await shrinkForUpload(file));
      await request(url, { method: "POST", body });
      toast("הקובץ צורף", "success");
      router.refresh();
    }, "הקובץ לא צורף. נסו שוב.");

  const download = (file: RegistrationAttachmentRow) =>
    run(async () => {
      const data = await request(`${url}?attachmentId=${file.id}`);
      if (!data.url) throw new Error("");
      // the link is served as a download, so the page stays where it is (also on phones)
      window.location.assign(data.url);
    }, "ההורדה נכשלה");

  const remove = (file: RegistrationAttachmentRow) => {
    if (!window.confirm(`למחוק את הקובץ "${file.file_name}"? אי אפשר לשחזר.`)) return;
    void run(async () => {
      await request(`${url}?attachmentId=${file.id}`, { method: "DELETE" });
      toast("הקובץ נמחק", "success");
      router.refresh();
    }, "המחיקה נכשלה");
  };

  return (
    <div className="flex flex-col gap-1 items-start min-w-[130px]">
      {files.map((file) => (
        <div key={file.id} className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void download(file)}
            className="text-xs underline text-right break-all py-1"
            style={{ color: "var(--brand-accent)" }}
            aria-label={`הורדת ${file.file_name}`}
          >
            {file.file_name}
          </button>
          {!readOnly && (
            <button
              type="button"
              disabled={busy}
              onClick={() => remove(file)}
              className="text-xs px-2 py-1"
              style={{ color: "#c43030" }}
              aria-label={`מחיקת ${file.file_name}`}
            >
              ✕
            </button>
          )}
        </div>
      ))}
      {!readOnly && (
        <>
          <input
            ref={input}
            type="file"
            accept="application/pdf,image/jpeg,image/png"
            className="sr-only"
            tabIndex={-1}
            aria-label={`צירוף קובץ ל${name}`}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void upload(file);
            }}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => input.current?.click()}
            className="text-xs font-medium rounded-md border px-3 py-1.5 disabled:opacity-50 hover-nudge"
            style={{ borderColor: "var(--brand-border)", color: "var(--brand-accent)" }}
          >
            {busy ? "רגע..." : "+ צרף קובץ"}
          </button>
          <span className="text-[11px]" style={{ color: "var(--brand-text-muted)" }}>
            PDF או תמונה
          </span>
        </>
      )}
    </div>
  );
}
