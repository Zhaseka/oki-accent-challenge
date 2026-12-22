import { KK } from "./kk";

// Два режима: для русскоговорящих и для казахскоговорящих. Русская строка служит ключом перевода.
export type Lang = "ru" | "kk";
export const LANG_COOKIE = "oki-lang";
export const isLang = (x: unknown): x is Lang => x === "ru" || x === "kk";

export type T = (ru: string, vars?: Record<string, string | number>) => string;

export const translator =
  (lang: Lang): T =>
  (ru, vars) => {
    const s = lang === "kk" ? (KK[ru] ?? ru) : ru;
    return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : s;
  };

// Месяцы свои: казахские даты есть не во всех браузерах.
const KK_MONTHS = ["қаңтар", "ақпан", "наурыз", "сәуір", "мамыр", "маусым", "шілде", "тамыз", "қыркүйек", "қазан", "қараша", "желтоқсан"];

export function dateText(d: Date, lang: Lang) {
  const other = d.getFullYear() !== new Date().getFullYear();
  if (lang === "kk") return other ? `${d.getFullYear()} ж. ${d.getDate()} ${KK_MONTHS[d.getMonth()]}` : `${d.getDate()} ${KK_MONTHS[d.getMonth()]}`;
  return d.toLocaleDateString("ru-RU", { day: "numeric", month: "long", ...(other && { year: "numeric" }) });
}
