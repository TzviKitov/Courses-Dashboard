"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useToast } from "@/components/ui/Toast";
import { COURSE_CREATE_STEP_KEY } from "@/lib/course/create-wizard";

interface MyCoursesActionsProps {
  landingId: string;
  isPublic: boolean;
}

export function MyCoursesActions({ landingId, isPublic }: MyCoursesActionsProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();

  const togglePublic = () => {
    startTransition(async () => {
      try {
        const r = await fetch(`/api/landings/${landingId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ is_public: !isPublic }),
        });
        if (!r.ok) {
          const data = await r.json().catch(() => ({}));
          throw new Error(data.error || "עדכון הסטטוס נכשל");
        }
        toast(isPublic ? "המענה הוסתר" : "המענה פורסם", "success");
        router.refresh();
      } catch (e) {
        toast(e instanceof Error ? e.message : "עדכון הסטטוס נכשל", "error");
      }
    });
  };

  // Open this activity again: copy it into the create wizard, where everything can be changed.
  const reopen = () => {
    startTransition(async () => {
      try {
        const r = await fetch(`/api/landings/${landingId}/draft`, { cache: "no-store" });
        const data = await r.json().catch(() => ({}));
        if (!r.ok || !data.success) throw new Error(data.error || "לא הצלחנו לפתוח שוב");
        let typed = "";
        try {
          typed = JSON.parse(localStorage.getItem("courseData") || "{}").course_details?.title || "";
        } catch {
          // an unreadable draft is nothing to keep
        }
        if (typed && !confirm(`יש טיוטה של "${typed}" שעוד לא פורסמה. להחליף אותה?`)) return;
        localStorage.setItem("courseData", JSON.stringify(data.draft));
        localStorage.setItem("courseDataVersion", "4");
        sessionStorage.removeItem(COURSE_CREATE_STEP_KEY);
        window.location.assign("/create");
      } catch (e) {
        toast(e instanceof Error ? e.message : "לא הצלחנו לפתוח שוב", "error");
      }
    });
  };

  const handleDelete = () => {
    if (!confirm("למחוק את המענה? אפשר לשחזר אותו עד 30 יום.")) return;
    startTransition(async () => {
      try {
        const r = await fetch(`/api/landings/${landingId}`, {
          method: "DELETE",
        });
        if (!r.ok) {
          const data = await r.json().catch(() => ({}));
          throw new Error(data.error || "המחיקה נכשלה");
        }
        toast("המענה נמחק", "success");
        router.refresh();
      } catch (e) {
        toast(e instanceof Error ? e.message : "המחיקה נכשלה", "error");
      }
    });
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Link
        href={`/dashboard/my/${landingId}`}
        prefetch
        className="inline-flex items-center justify-center px-3 min-h-12 text-xs font-bold rounded-md border hover-nudge"
        style={{ borderColor: "var(--brand-border)", color: "var(--brand-text)" }}
      >
        ניהול
      </Link>
      <button
        type="button"
        onClick={reopen}
        disabled={isPending}
        title="מענה חדש עם אותם פרטים ועיצוב"
        className="inline-flex items-center justify-center px-3 min-h-12 text-xs font-bold rounded-md border hover-nudge disabled:opacity-50"
        style={{ borderColor: "var(--brand-accent)", color: "var(--brand-accent)" }}
      >
        לפתוח שוב
      </button>
      <Link
        href={`/dashboard/my/${landingId}/registrants`}
        prefetch
        className="inline-flex items-center justify-center px-3 min-h-12 text-xs font-bold rounded-md text-white hover-nudge"
        style={{ background: "var(--brand-accent)" }}
      >
        נרשמים
      </Link>
      <a
        href={`/api/landings/${landingId}/registrations?format=csv&notes=1`}
        className="inline-flex items-center justify-center px-3 min-h-12 text-xs font-medium underline hover-wiggle"
        style={{ color: "var(--brand-text-muted)" }}
      >
        CSV
      </a>
      <button
        type="button"
        onClick={togglePublic}
        disabled={isPending}
        className="inline-flex items-center justify-center px-3 min-h-12 text-xs font-medium underline disabled:opacity-50 hover-wiggle"
        style={{ color: "var(--brand-text-muted)" }}
      >
        {isPublic ? "הסתר" : "פרסם"}
      </button>
      <button
        type="button"
        onClick={handleDelete}
        disabled={isPending}
        className="inline-flex items-center justify-center px-3 min-h-12 text-xs font-medium underline disabled:opacity-50 hover-wiggle"
        style={{ color: "#c43030" }}
      >
        מחק
      </button>
    </div>
  );
}
