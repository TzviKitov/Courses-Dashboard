import Link from "next/link";

type Tab = "edit" | "design" | "registrants" | "interviews" | "followup" | "manage";

const TABS: { key: Tab; label: string; href: (id: string) => string }[] = [
  { key: "edit", label: "פרטי המענה, דף הנחיתה וההרשמה", href: (id) => `/dashboard/my/${id}/edit` },
  { key: "design", label: "באנר, תמונות ועיצוב", href: (id) => `/dashboard/my/${id}/design` },
  { key: "registrants", label: "נרשמים", href: (id) => `/dashboard/my/${id}/registrants` },
  { key: "interviews", label: "ראיונות", href: (id) => `/dashboard/my/${id}/interviews` },
  { key: "followup", label: "קבלה, סיום ומעקב", href: (id) => `/dashboard/my/${id}/followup` },
  { key: "manage", label: "ניהול", href: (id) => `/dashboard/my/${id}` },
];

/**
 * One place to move between everything a guide can change on an existing course: the details
 * and landing page, the banner and images, the registrants, and the management page. Shown on
 * each of those pages, plus a link to the live page.
 */
export function CourseEditTabs({ landingId, active }: { landingId: string; active: Tab }) {
  return (
    <nav aria-label="עריכת המענה" className="mb-6 flex flex-wrap items-center gap-2">
      {TABS.map((tab) => {
        const current = tab.key === active;
        return (
          <Link
            key={tab.key}
            href={tab.href(landingId)}
            aria-current={current ? "page" : undefined}
            className="px-4 h-10 inline-flex items-center rounded-full border text-sm font-semibold"
            style={{
              borderColor: current ? "var(--brand-accent)" : "var(--brand-border)",
              background: current ? "var(--brand-accent)" : "transparent",
              color: current ? "#fff" : "var(--brand-text)",
            }}
          >
            {tab.label}
          </Link>
        );
      })}
      <Link
        href={`/l/${landingId}`}
        className="ms-auto px-4 h-10 inline-flex items-center rounded-full border text-sm"
        style={{ borderColor: "var(--brand-border)", color: "var(--brand-text-muted)" }}
      >
        לדף המענה
      </Link>
    </nav>
  );
}
