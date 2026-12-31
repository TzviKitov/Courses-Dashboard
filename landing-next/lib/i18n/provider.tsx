"use client";

import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";
import { tr, type TKey, type TVars } from "./index";
import { DEFAULT_LANG, type Lang } from "./lang";

const LangContext = createContext<Lang>(DEFAULT_LANG);

/** Hands the language chosen on the server (the `av-lang` cookie) to client components. */
export function I18nProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  return <LangContext.Provider value={lang}>{children}</LangContext.Provider>;
}

export function useLang(): Lang {
  return useContext(LangContext);
}

/** `const { t, lang } = useT()` then `t("filters.searchLabel")`. */
export function useT() {
  const lang = useLang();
  const t = useCallback((key: TKey, vars?: TVars) => tr(lang, key, vars), [lang]);
  return useMemo(() => ({ t, lang }), [t, lang]);
}
