"use client";

import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { translate, type Language, type MessageKey, type MessageValues, type Translate } from "@/lib/i18n/messages";

type LocaleValue = { language: Language; t: Translate; setLanguage: (language: Language) => void };

const LocaleContext = createContext<LocaleValue>({
  language: "ja",
  setLanguage: () => {},
  t: (key, vars) => translate("ja", key, vars),
});

function routeTitle(path: string): MessageKey {
  if (path === "/privacy") return "release.privacy";
  if (path === "/licenses") return "release.licenses";
  if (path.startsWith("/solver")) return "page.solver";
  if (path.startsWith("/detect")) return "page.scanner";
  if (path.startsWith("/library")) return "page.library";
  if (path.startsWith("/saved")) return "page.saved";
  if (path.startsWith("/logs")) return "page.procedures";
  if (path.startsWith("/demo")) return "page.demo";
  if (path.startsWith("/help")) return "page.help";
  return path === "/evaluate" ? "page.evaluate" : "page.solver";
}

export function LocaleProvider({ initial, children }: { initial: Language; children: ReactNode }) {
  const [language, updateLanguage] = useState(initial);
  const pathname = usePathname();
  const setLanguage = useCallback((next: Language) => {
    document.cookie = `aes-language=${next}; Path=/; Max-Age=31536000; SameSite=Lax`;
    document.documentElement.lang = next;
    updateLanguage(next);
  }, []);
  const t = useCallback<Translate>((key, vars) => translate(language, key, vars), [language]);
  const value = useMemo(() => ({ language, t, setLanguage }), [language, t, setLanguage]);
  useEffect(() => {
    const updateTitle = () => {
      const key = pathname.startsWith("/library") && location.hash.startsWith("#practice:") ? "page.trainer" : routeTitle(pathname);
      document.title = `${t(key)} | AES`;
    };
    updateTitle();
    window.addEventListener("hashchange", updateTitle);
    return () => window.removeEventListener("hashchange", updateTitle);
  }, [pathname, t]);
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export const useLocale = () => useContext(LocaleContext);

export function Text({ id, values }: { id: MessageKey; values?: MessageValues }) {
  return useLocale().t(id, values);
}
