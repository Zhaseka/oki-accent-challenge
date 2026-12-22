import type { T } from "./i18n";
import { LEVELS, type Level, type TestResult } from "./level";
import { SOUNDS, type SoundKey } from "./sounds";
import { twisterFor } from "./twisters";

export const PURPOSES = [
  { id: "travel", icon: "✈️", label: "Путешествия", topic: "аэропорт, кафе, отель" },
  { id: "work", icon: "💼", label: "Работа и карьера", topic: "созвоны и знакомство с коллегами" },
  { id: "abroad", icon: "🎓", label: "Учёба или переезд", topic: "университет и быт в новой стране" },
  { id: "talk", icon: "💬", label: "Общаться без стеснения", topic: "живые разговоры на твои темы" },
] as const;
export type Purpose = (typeof PURPOSES)[number]["id"];
export const MINUTES = [
  { m: 10, icon: "🐢", label: "Спокойно" },
  { m: 15, icon: "🚶", label: "Регулярно" },
  { m: 30, icon: "🏃", label: "Серьёзно" },
  { m: 45, icon: "⚡", label: "Интенсивно" },
];

// Цены с okilang.app на 22 декабря 2026 года. half — цена со скидкой −50% из демо-колеса, у Oki такой скидки нет.
export const PRICES = {
  monthly: { label: "Ежемесячно", perMonth: "$10", total: "$10 в месяц", half: { perMonth: "$5", total: "$5 в месяц" } },
  yearly: { label: "Годовой", perMonth: "$7.33", total: "$88 в год", half: { perMonth: "$3.67", total: "$44 в год" } },
};

// Ориентир: около 30 часов разговорной практики на следующий уровень произношения. Это допущение демо.
const HOURS_PER_LEVEL = 30;

export type DayTask = { icon: string; title: string; text: string; minutes: number; href?: string };
export type Plan = {
  next: Level;
  nextDate: Date;
  target: Level;
  targetDate: Date;
  sounds: SoundKey[];
  day: DayTask[];
  weeks: { title: string; text: string }[];
};

const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);

/** Уровни, которые можно выбрать целью. Для C1 цель одна: удержать его. */
export const targetsFor = (level: Level): Level[] => {
  const up = LEVELS.slice(LEVELS.indexOf(level) + 1);
  return up.length ? up : ["C1"];
};

export function buildPlan(r: TestResult, purpose: Purpose, target: Level, minutes: number, t: T, now = new Date()): Plan {
  const next = targetsFor(r.level)[0];
  const days = Math.ceil((HOURS_PER_LEVEL * 60) / minutes);
  const steps = Math.max(1, LEVELS.indexOf(target) - LEVELS.indexOf(r.level));
  const sounds = r.weak.length ? r.weak : (["th", "w", "r"] as SoundKey[]);
  const topic = t(PURPOSES.find((p) => p.id === purpose)!.topic);

  // Минуты дня делим так, чтобы сумма всегда сходилась с обещанной.
  const warm = Math.max(2, Math.round(minutes * 0.3));
  const words = Math.max(2, Math.round(minutes * 0.2));
  const talk = minutes - warm - words;
  const ipa = (k: SoundKey) => `/${SOUNDS[k].ipa}/`;

  return {
    next,
    nextDate: addDays(now, days),
    target,
    targetDate: addDays(now, days * steps),
    sounds,
    day: [
      { icon: "👄", title: t("Звук {ipa}", { ipa: ipa(sounds[0]) }), text: t("Скороговорка и камера-зеркало"), minutes: warm, href: `/?t=${twisterFor(sounds[0]).id}` },
      { icon: "🎙", title: t("Разговор с Оки"), text: t("Тема: {topic}", { topic }), minutes: talk },
      { icon: "🃏", title: t("Карточки слов"), text: t("Новые слова сразу вслух"), minutes: words },
    ],
    weeks: [
      { title: t("Звук {ipa}", { ipa: ipa(sounds[0]) }), text: t(SOUNDS[sounds[0]].tip) },
      sounds[1]
        ? { title: t("Звук {ipa}", { ipa: ipa(sounds[1]) }), text: t(SOUNDS[sounds[1]].tip) }
        : { title: t("Слитная речь"), text: t("Связываем слова, как это делают носители") },
      { title: t("Живой разговор"), text: t("Говорим на твою тему: {topic}", { topic }) },
      { title: t("Новый замер"), text: t("Те же три фразы и сравнение с первым видео") },
    ],
  };
}
