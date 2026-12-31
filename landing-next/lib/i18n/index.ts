import { DICTIONARY, type TKey } from "./dictionary";
import type { Lang } from "./lang";

export { DICTIONARY, type TKey } from "./dictionary";
export {
  DEFAULT_LANG,
  LANG_COOKIE,
  LANG_COOKIE_MAX_AGE,
  otherLang,
  parseLang,
  type Lang,
} from "./lang";

/** The "מענה ברשת" support banner is shown in Hebrew only. */
export function showSupportBanner(lang: Lang): boolean {
  return lang !== "ar";
}

export type TVars = Record<string, string | number>;

/** Translate one key. `{name}` placeholders are filled from `vars`. */
export function tr(lang: Lang, key: TKey, vars?: TVars): string {
  const text: string = DICTIONARY[key][lang];
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in vars ? String(vars[name]) : whole
  );
}

/** Same as `tr`, but for a key that is built at run time and may not exist. */
export function trOr(lang: Lang, key: string, fallback: string, vars?: TVars): string {
  return key in DICTIONARY ? tr(lang, key as TKey, vars) : fallback;
}

type Option<V extends string> = { value: V; label: string };

/**
 * Display labels for a list of stored values. Hebrew keeps the label that is written in
 * the option list, so nothing changes when the language is Hebrew. The stored values never change.
 */
export function localizeOptions<V extends string, O extends Option<V>>(
  lang: Lang,
  group: "courseType" | "gender" | "sector" | "availability" | "audience",
  options: readonly O[],
  valueOf: (option: O) => string = (option) => option.value
): O[] {
  return options.map((option) => ({
    ...option,
    label: lang === "he" ? option.label : trOr(lang, `${group}.${valueOf(option)}`, option.label),
  }));
}

/** One stored value (for example a sector) shown in the visitor's language. */
export function labelFor(
  lang: Lang,
  group: "courseType" | "gender" | "sector" | "availability" | "audience",
  value: string,
  hebrewLabel: string
): string {
  return lang === "he" ? hebrewLabel : trOr(lang, `${group}.${value}`, hebrewLabel);
}

/**
 * A course stores its audience as a Hebrew display text (for example "נוער"). In Arabic the
 * known audience names are replaced; anything a guide wrote by hand is shown as written.
 */
export function localizeAudienceText(
  lang: Lang,
  text: string,
  hebrewLabels: Record<string, string>
): string {
  if (lang === "he") return text;
  const byHebrew = new Map(Object.entries(hebrewLabels).map(([tag, label]) => [label, tag]));
  const parts = text.split(/\s*[,،]\s*/);
  const known = parts.every((part) => byHebrew.has(part.trim()));
  if (!known) return text;
  return parts.map((part) => tr(lang, `audience.${byHebrew.get(part.trim())}` as TKey)).join("، ");
}
