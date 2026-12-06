"use client";

import { useEffect, useState } from "react";
import { useToast } from "@/components/ui/Toast";

interface AccountOption {
  id: string;
  email: string | null;
  display_name: string | null;
  role: string;
  status: string;
}

/**
 * The list of accounts is the same for every row, and loading it is heavy (it reads every account).
 * It used to load once per row when the page opened, so a page with a dozen activities fired a
 * dozen heavy requests at once and rows failed to appear. Now it loads once, and only when a
 * panel is opened.
 */
let accountsRequest: Promise<AccountOption[]> | null = null;
function loadAccountOptions(): Promise<AccountOption[]> {
  if (!accountsRequest) {
    accountsRequest = fetch("/api/admin/accounts")
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok) throw new Error("load failed");
        return ((body.items ?? []) as AccountOption[]).filter(
          (a) => a.status === "active" && (a.role === "instructor" || a.role === "admin")
        );
      })
      .catch((error) => {
        accountsRequest = null; // try again next time
        throw error;
      });
  }
  return accountsRequest;
}

export function CourseInstructorsAdmin({ landingId }: { landingId: string }) {
  const [open, setOpen] = useState(false);
  const { toast } = useToast();
  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || accounts.length > 0) return;
    let live = true;
    loadAccountOptions()
      .then((items) => live && setAccounts(items))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [open, accounts.length]);

  const run = async (action: "set_owner" | "add" | "remove") => {
    if (!selectedId) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/landings/${landingId}/instructors`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, userId: selectedId }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "שגיאה");
      toast(
        action === "set_owner"
          ? "המדריך הראשי עודכן"
          : action === "add"
            ? "מדריך נוסף"
            : "מדריך הוסר",
        "success"
      );
    } catch (e) {
      toast(e instanceof Error ? e.message : "שגיאה", "error");
    } finally {
      setLoading(false);
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-2 px-2 py-1 rounded border text-xs"
        style={{ borderColor: "var(--brand-border)", color: "var(--brand-text-muted)" }}
      >
        ניהול מדריכים
      </button>
    );
  }

  return (
    <div
      className="mt-2 p-2 rounded-lg border text-xs space-y-2"
      style={{ borderColor: "var(--brand-border)" }}
    >
      <p style={{ color: "var(--brand-text-muted)" }}>ניהול מדריכים לקורס</p>
      <select
        value={selectedId}
        onChange={(e) => setSelectedId(e.target.value)}
        className="w-full h-8 px-2 rounded border text-xs"
        style={{ borderColor: "var(--brand-border)" }}
      >
        <option value="">בחר מדריך...</option>
        {accounts.map((a) => (
          <option key={a.id} value={a.id}>
            {(a.display_name || a.email || a.id).slice(0, 40)}
            {a.email ? ` · ${a.email}` : ""}
          </option>
        ))}
      </select>
      <div className="flex flex-wrap gap-1">
        <button
          type="button"
          disabled={loading || !selectedId}
          onClick={() => void run("set_owner")}
          className="px-2 py-1 rounded border"
          style={{ borderColor: "var(--brand-border)" }}
        >
          החלף ראשי
        </button>
        <button
          type="button"
          disabled={loading || !selectedId}
          onClick={() => void run("add")}
          className="px-2 py-1 rounded border"
          style={{ borderColor: "var(--brand-border)" }}
        >
          הוסף
        </button>
        <button
          type="button"
          disabled={loading || !selectedId}
          onClick={() => void run("remove")}
          className="px-2 py-1 rounded border text-red-600"
          style={{ borderColor: "var(--brand-border)" }}
        >
          הסר שותף
        </button>
      </div>
    </div>
  );
}
