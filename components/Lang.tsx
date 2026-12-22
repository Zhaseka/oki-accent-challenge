"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { LANG_COOKIE, translator, type Lang, type T } from "@/lib/i18n";

const Ctx = createContext<{ lang: Lang; t: T; setLang: (l: Lang) => void }>({ lang: "ru", t: translator("ru"), setLang: () => {} });
export const useLang = () => useContext(Ctx);

export function LangProvider({ initial, children }: { initial: Lang; children: ReactNode }) {
  const [lang, setLang] = useState(initial);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.cookie = `${LANG_COOKIE}=${lang}; path=/; max-age=31536000; samesite=lax`;
  }, [lang]);
  const value = useMemo(() => ({ lang, t: translator(lang), setLang }), [lang]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

const OPTIONS: { id: Lang; short: string; full: string }[] = [
  { id: "ru", short: "РУС", full: "Русский" },
  { id: "kk", short: "ҚАЗ", full: "Қазақша" },
];

export function LangSwitch() {
  const { lang, setLang } = useLang();
  return (
    <div className="lang" role="radiogroup" aria-label="Тіл / Язык">
      {OPTIONS.map((o) => (
        <button key={o.id} type="button" role="radio" lang={o.id} aria-checked={lang === o.id} aria-label={o.full} onClick={() => setLang(o.id)}>
          {o.short}
        </button>
      ))}
    </div>
  );
}
