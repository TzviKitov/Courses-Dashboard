import { Suspense } from "react";
import { connection } from "next/server";
import {
  DashboardShell,
  DashboardFilters,
  SupportBanner,
} from "@/components/dashboard";
import { PreserveViewLink } from "@/components/navigation/PreserveViewLink";
import { BulkCourseGallery } from "@/components/dashboard/BulkCourseGallery";
import { WallDivider } from "@/components/ui/brand";
import { BrandMark } from "@/components/ui/BrandMark";
import {
  dashboardHref,
  filtersToListParams,
  hasActiveFilters,
  hasActiveSearch,
  parseDashboardFilters,
} from "@/lib/dashboard/filter-params";
import { tr, type Lang } from "@/lib/i18n";
import {
  SHOW_ALL_HREF,
  galleryParamsForLang,
  keepEmptyQueryExplicit,
  shouldApplyArabicDefaults,
} from "@/lib/i18n/gallery-defaults";
import { getLang } from "@/lib/i18n/server";
import { listLandings } from "@/lib/landings/list-landings";
import { getLikedLandingIds } from "@/lib/landings/liked-ids";
import { isAdmin } from "@/lib/auth/admin";
import { getCurrentUser } from "@/lib/supabase/ssr";
import { getSupabaseAdmin, isSupabaseDbEnabled } from "@/lib/supabase/server";

export async function generateMetadata() {
  const lang = await getLang();
  return {
    // the same text the layout template builds in Hebrew, with the site name in the visitor's language
    title: {
      absolute: `${tr(lang, "gallery.title")} | ${tr(lang, "site.name")} | ${tr(lang, "site.owner")}`,
    },
    description: tr(lang, "gallery.metaDescription"),
  };
}

export const dynamic = "force-dynamic";

interface DashboardPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function DashboardPage({ searchParams }: DashboardPageProps) {
  await connection();

  const lang = await getLang();
  const params = await searchParams;
  // Arabic opens on east Jerusalem courses that are open for registration, until the visitor picks any filter
  const defaultsApplied = shouldApplyArabicDefaults(lang, params);
  const filters = parseDashboardFilters(galleryParamsForLang(lang, params));
  const { items, error } = await listLandings(filtersToListParams(filters));

  if (process.env.NODE_ENV === "development") {
    console.log("[dashboard] listLandings:", {
      count: items.length,
      error,
      filters: filtersToListParams(filters),
    });
  }

  const searchActive = hasActiveSearch(filters);
  const filtersActive = hasActiveFilters(filters);
  const likedIds = error
    ? new Set<string>()
    : await getLikedLandingIds(items.map((i) => i.id));
  const manageableIds = error ? [] : await getGalleryManageableIds(items.map((i) => i.id));

  return (
    <DashboardShell
      theme="public"
      title={tr(lang, "gallery.title")}
      subtitle={tr(lang, "gallery.subtitle")}
    >
      <div className="px-4 sm:px-6">
      <Suspense fallback={<FiltersSkeleton />}>
        <DashboardFilters />
      </Suspense>
      </div>

      <WallDivider />

      {searchActive && (
        <p
          className="px-4 sm:px-6 mt-4 text-base flex items-center gap-3 flex-wrap"
          style={{ color: "var(--color-text-muted)" }}
        >
          <span>{tr(lang, "gallery.searchResults", { q: filters.q ?? "" })}</span>
          <PreserveViewLink
            href={keepEmptyQueryExplicit(lang, dashboardHref(filters, { search: false, filters: true }))}
            fallbackFocus="gallery-search"
            className="text-sm font-medium underline-offset-4 hover:underline hover-wiggle"
            style={{ color: "var(--brand-accent)" }}
          >
            {tr(lang, "gallery.clearSearch")}
          </PreserveViewLink>
        </p>
      )}

      {defaultsApplied && (
        <p
          className="px-4 sm:px-6 mt-4 text-base flex items-center gap-3 flex-wrap"
          style={{ color: "var(--color-text-muted)" }}
        >
          <span>{tr(lang, "gallery.defaultNote")}</span>
          <PreserveViewLink
            href={SHOW_ALL_HREF}
            className="text-sm font-medium underline-offset-4 hover:underline hover-wiggle"
            style={{ color: "var(--brand-accent)" }}
          >
            {tr(lang, "gallery.showAll")}
          </PreserveViewLink>
        </p>
      )}

      {error ? (
        <ErrorState message={error} lang={lang} />
      ) : items.length === 0 ? (
        <EmptyState
          lang={lang}
          hasSearch={searchActive}
          hasFilters={filtersActive}
          clearSearchHref={keepEmptyQueryExplicit(lang, dashboardHref(filters, { search: false, filters: true }))}
          clearFiltersHref={keepEmptyQueryExplicit(lang, dashboardHref(filters, { search: true, filters: false }))}
        />
      ) : (
        <BulkCourseGallery
          items={items}
          likedIds={[...likedIds]}
          manageableIds={manageableIds}
        />
      )}

      <SupportBanner />
    </DashboardShell>
  );
}

async function getGalleryManageableIds(visibleIds: string[]): Promise<string[]> {
  if (!isSupabaseDbEnabled() || visibleIds.length === 0) return [];

  const user = await getCurrentUser();
  if (!user) return [];
  if (isAdmin(user)) return visibleIds;

  const { data, error } = await getSupabaseAdmin()
    .from("landings")
    .select("id")
    .eq("owner_id", user.id)
    .in("id", visibleIds);

  if (error) {
    console.error("[dashboard] failed to resolve manageable courses:", error);
    return [];
  }

  return (data ?? []).map((row: { id: string }) => row.id);
}

function FiltersSkeleton() {
  return (
    <div
      className="rounded-2xl border p-5 mb-8 animate-pulse"
      style={{
        background: "var(--brand-surface)",
        borderColor: "var(--brand-border)",
      }}
    >
      <div className="h-5 w-28 rounded bg-gray-100 mb-4" />
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className="h-10 rounded-lg bg-gray-100" />
        ))}
      </div>
    </div>
  );
}

function ErrorState({ message, lang }: { message: string; lang: Lang }) {
  return (
    <div
      className="rounded-2xl border p-10 text-center"
      style={{
        background: "var(--brand-surface)",
        borderColor: "var(--brand-border)",
      }}
    >
      <h2 className="text-lg font-bold mb-1" style={{ color: "var(--brand-text)" }}>
        {tr(lang, "gallery.loadError")}
      </h2>
      <p className="text-sm" style={{ color: "var(--brand-text-muted)" }}>
        {message}
      </p>
    </div>
  );
}

function EmptyState({
  lang,
  hasSearch,
  hasFilters,
  clearSearchHref,
  clearFiltersHref,
}: {
  lang: Lang;
  hasSearch: boolean;
  hasFilters: boolean;
  clearSearchHref: string;
  clearFiltersHref: string;
}) {
  const narrowed = hasSearch || hasFilters;
  const title = hasSearch && hasFilters
    ? tr(lang, "gallery.emptySearchAndFilters")
    : hasSearch
      ? tr(lang, "gallery.emptySearch")
      : hasFilters
        ? tr(lang, "gallery.emptyFilters")
        : tr(lang, "gallery.emptyNone");
  const hint = hasSearch && hasFilters
    ? tr(lang, "gallery.hintSearchAndFilters")
    : hasSearch
      ? tr(lang, "gallery.hintSearch")
      : hasFilters
        ? tr(lang, "gallery.hintFilters")
        : tr(lang, "gallery.hintNone");
  return (
    <div
      className="rounded-2xl border p-10 text-center"
      style={{
        background: "var(--brand-surface)",
        borderColor: "var(--brand-border)",
        boxShadow: "var(--brand-shadow)",
      }}
    >
      <BrandMark className="av-empty-mark" />
      <h2
        className="text-lg font-bold mb-1"
        style={{ color: "var(--brand-text)" }}
      >
        {title}
      </h2>
      <p className="text-sm mb-4" style={{ color: "var(--brand-text-muted)" }}>
        {hint}
      </p>
      {!narrowed && (
        <PreserveViewLink
          href="/dashboard?availability=all"
          className="inline-block text-sm font-medium underline-offset-4 hover:underline hover-wiggle"
          style={{ color: "var(--brand-accent)" }}
        >
          {tr(lang, "gallery.showEnded")}
        </PreserveViewLink>
      )}
      {narrowed && (
        <div className="flex items-center justify-center gap-4 flex-wrap">
          {hasSearch && (
            <PreserveViewLink
              href={clearSearchHref}
              fallbackFocus="gallery-search"
              className="inline-block text-sm font-medium underline-offset-4 hover:underline hover-wiggle"
              style={{ color: "var(--brand-accent)" }}
            >
              {tr(lang, "gallery.clearSearch")}
            </PreserveViewLink>
          )}
          {hasFilters && (
            <PreserveViewLink
              href={clearFiltersHref}
              fallbackFocus="gallery-search"
              className="inline-block text-sm font-medium underline-offset-4 hover:underline hover-wiggle"
              style={{ color: "var(--brand-accent)" }}
            >
              {tr(lang, "gallery.clearFilters")}
            </PreserveViewLink>
          )}
        </div>
      )}
    </div>
  );
}
