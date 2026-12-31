import { otherLang, tr, type Lang } from "@/lib/i18n";

/** Name of each language in its own script (shown on the button, never translated). */
const NATIVE_NAME: Record<Lang, string> = { he: "עברית", ar: "العربية" };

/**
 * Small button for the public header: offers the other language. A plain form post to
 * /api/lang, so it works without JavaScript; the route sets the cookie and comes back here.
 */
export function LanguageSwitch({ lang }: { lang: Lang }) {
  // Hebrew is the default and the Arabic site is reached through the /ar address, so the
  // button only shows once someone is already reading Arabic (to get back to Hebrew).
  if (lang === "he") return null;
  const next = otherLang(lang);
  return (
    <form action="/api/lang" method="post" className="shrink-0">
      <input type="hidden" name="lang" value={next} />
      <button
        type="submit"
        className="av-btn av-btn-ghost av-lang-btn"
        lang={next}
        aria-label={tr(lang, "lang.switchAria")}
        style={{ minHeight: 40, paddingInline: 12, fontSize: 14 }}
      >
        {NATIVE_NAME[next]}
      </button>
    </form>
  );
}
