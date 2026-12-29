"use client";

import { useState, useTransition } from "react";
import { ArchMedia, audienceColors, audienceTint, sectorColors } from "@/components/ui/brand";
import {
  getAvailabilityStatusLabel,
  getLandingAvailabilityStatus,
} from "@/lib/landings/availability";
import type { LandingsSummary } from "@/lib/supabase/types";
import { SECTOR_OPTIONS, TARGET_AUDIENCE_LABELS } from "@/types/course";
import { labelFor, tr, type Lang } from "@/lib/i18n";
import { useT } from "@/lib/i18n/provider";

interface CourseTileProps {
  item: LandingsSummary;
  initialLiked?: boolean;
  selectionMode?: boolean;
  selected?: boolean;
  onSelectedChange?: (selected: boolean) => void;
  /** First screenful of banners load eagerly. */
  priority?: boolean;
}

const AUDIENCE_LABEL: Record<string, string> = TARGET_AUDIENCE_LABELS;

const SECTOR_LABEL: Record<string, string> = Object.fromEntries(
  SECTOR_OPTIONS.map((o) => [o.value, o.label])
);

function formatStartDate(lang: Lang, iso: string | null): string {
  if (!iso) return tr(lang, "tile.flexibleDate");
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12) return iso;
  return tr(lang, "tile.dateFormat", {
    day,
    month: tr(lang, `month.${month}` as "month.1"),
    year,
  });
}

function formatPrice(lang: Lang, price: number): string {
  if (price === 0) return tr(lang, "tile.free");
  const rounded = Math.round(price);
  const withCommas = String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return tr(lang, "tile.price", { n: withCommas });
}

export function CourseTile({
  item,
  initialLiked = false,
  selectionMode = false,
  selected = false,
  onSelectedChange,
  priority = false,
}: CourseTileProps) {
  const { t, lang } = useT();
  const [likes, setLikes] = useState(item.likesCount);
  const [liked, setLiked] = useState(initialLiked);
  const [isPending, startTransition] = useTransition();
  const status = getLandingAvailabilityStatus({
    startDate: item.startDate,
    endDate: item.endDate,
    courseType: item.courseType,
  });
  const ended = status === "ended";
  const sticker =
    status === "open"
      ? t("tile.openForRegistration")
      : getAvailabilityStatusLabel(status, lang);

  const toggleLike = () => {
    startTransition(async () => {
      try {
        const r = await fetch(`/api/landings/${item.id}/likes`, { method: "POST" });
        const data = await r.json();
        if (data?.success) {
          setLikes(data.count);
          setLiked(Boolean(data.liked));
        }
      } catch {
        // ignore - leaves UI unchanged
      }
    });
  };

  return (
    <article
      className={`av-card${ended ? " is-done" : ""}${selected ? " is-selected" : ""}`}
    >
      {selectionMode && onSelectedChange ? (
        <label className="av-card-select">
          <input
            type="checkbox"
            checked={selected}
            onChange={(event) => onSelectedChange(event.target.checked)}
          />
          <span className="material-symbols-rounded" aria-hidden>
            {selected ? "check" : ""}
          </span>
          <span className="sr-only">
            {selected ? "בטל בחירה של" : "בחר למחיקה את"} {item.title || "המענה"}
          </span>
        </label>
      ) : null}
      <a href={`/l/${item.id}`} className="av-card-link">
        <ArchMedia src={item.bannerThumbUrl} alt={item.title || t("tile.courseAlt")} tint={audienceTint(item.targetAudienceTags)} priority={priority} noImageLabel={t("tile.noImage")} />
        <span className={`av-sticker${ended ? " is-done" : ""}`}>{sticker}</span>
        <h3>{item.title || t("tile.untitled")}</h3>
        <p className="av-desc">{item.description}</p>
        <div className="av-meta">
          <span className="material-symbols-rounded" aria-hidden style={{ fontSize: 20 }}>
            calendar_month
          </span>
          <bdi>{formatStartDate(lang, item.startDate)}</bdi>
          {typeof item.price === "number" ? <span className="av-price">{formatPrice(lang, item.price)}</span> : null}
        </div>
        <div className="av-tags">
          {item.targetAudienceTags.slice(0, 2).map((tag) => (
            <span key={tag} className="av-tag" style={audienceColors(tag)}>
              {labelFor(lang, "audience", tag, AUDIENCE_LABEL[tag] || tag)}
            </span>
          ))}
          {item.sector ? (
            <span className="av-tag" style={sectorColors(item.sector)}>
              {labelFor(lang, "sector", item.sector, SECTOR_LABEL[item.sector] || item.sector)}
            </span>
          ) : null}
        </div>
        {/* The sticker says the state; the button says what a press does. */}
        <span className={`av-btn ${ended || status === "registration_closed" ? "av-btn-ghost" : "av-btn-primary"}`}>
          {ended || status === "registration_closed" ? t("tile.viewOnly") : t("tile.details")}
          <span className="material-symbols-rounded" aria-hidden style={{ fontSize: 20 }}>
            arrow_back
          </span>
        </span>
      </a>
      <button
        type="button"
        onClick={toggleLike}
        disabled={isPending}
        aria-pressed={liked}
        aria-label={liked ? t("tile.unlike") : t("tile.like")}
        className="av-fav"
      >
        <span
          className="material-symbols-rounded"
          aria-hidden
          style={{ fontSize: 20, fontVariationSettings: `'FILL' ${liked ? 1 : 0}, 'wght' 500, 'GRAD' 0, 'opsz' 24` }}
        >
          favorite
        </span>
        <span className="tabular-nums text-xs">{likes}</span>
      </button>
    </article>
  );
}
