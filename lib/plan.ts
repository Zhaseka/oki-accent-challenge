import { CRITERIA, type CriterionKey, type SpeakingResult } from "./ielts";
import { SOUNDS, type SoundKey } from "./sounds";
import { twisterFor } from "./twisters";

export const TARGETS = [5.5, 6, 6.5, 7, 7.5, 8];
export const PURPOSES = [
  { id: "ielts", icon: "🎓", label: "Сдать IELTS", topic: "вопросы Part 1 и Part 2" },
  { id: "work", icon: "💼", label: "Работа и карьера", topic: "созвоны и собеседования" },
  { id: "abroad", icon: "✈️", label: "Учёба или переезд", topic: "университет и быт за границей" },
  { id: "talk", icon: "💬", label: "Говорить без стеснения", topic: "живые разговоры на твои темы" },
] as const;
export type Purpose = (typeof PURPOSES)[number]["id"];
export const MINUTES = [
  { m: 10, icon: "🐢", label: "Спокойно" },
  { m: 15, icon: "🚶", label: "Регулярно" },
  { m: 30, icon: "🏃", label: "Серьёзно" },
  { m: 45, icon: "⚡", label: "Интенсивно" },
];

// Цены с okilang.app на 22 декабря 2026 года.
export const PRICES = {
  monthly: { label: "Ежемесячно", perMonth: "$10", total: "$10 в месяц" },
  yearly: { label: "Годовой", perMonth: "$7.33", total: "$88 в год" },
};

// Ориентир: около 30 часов разговорной практики на полбалла Speaking. Это допущение демо, а не норма IELTS.
const HOURS_PER_HALF = 30;

export type DayTask = { icon: string; title: string; text: string; minutes: number; href?: string };
export type Plan = {
  nextBand: number;
  nextDate: Date;
  target: number;
  targetDate: Date;
  focus: CriterionKey[];
  sounds: SoundKey[];
  day: DayTask[];
  weeks: { title: string; text: string }[];
};

const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);

const WEEK: Record<CriterionKey, { title: string; text: string }> = {
  fluency: { title: "Говорить без пауз", text: "Ответы по 40 секунд без остановки, фразы-заполнители вместо тишины" },
  lexical: { title: "Живой словарь", text: "По 8 слов в день из твоих ответов, сразу в новых предложениях" },
  grammar: { title: "Связные предложения", text: "because, although, which и разбор твоих ошибок" },
  pronunciation: { title: "Чистые звуки", text: "Зеркало и скороговорки на слабые звуки" },
};

export function buildPlan(r: SpeakingResult, weak: SoundKey[], purpose: Purpose, target: number, minutes: number, now = new Date()): Plan {
  const goal = Math.max(target, r.band + 0.5);
  const daysPerHalf = Math.ceil((HOURS_PER_HALF * 60) / minutes);
  const halves = Math.round((goal - r.band) * 2);
  const focus = r.tips.map((t) => t.key);
  const sounds = weak.length ? weak : (["th", "w", "r"] as SoundKey[]);
  const topic = PURPOSES.find((p) => p.id === purpose)!.topic;

  // Минуты дня делим так, чтобы сумма всегда сходилась с обещанной.
  const warm = Math.max(2, Math.round(minutes * 0.2));
  const words = Math.max(2, Math.round(minutes * 0.2));
  const talk = Math.round((minutes - warm - words) * 0.6);
  const review = minutes - warm - words - talk;
  const s = SOUNDS[sounds[0]];

  const week3 = focus.find((k) => k !== focus[0] && k !== focus[1])!;
  return {
    nextBand: r.band + 0.5,
    nextDate: addDays(now, daysPerHalf),
    target: goal,
    targetDate: addDays(now, daysPerHalf * halves),
    focus,
    sounds,
    day: [
      { icon: "👄", title: `Звук /${s.ipa}/`, text: "Скороговорка и камера-зеркало", minutes: warm, href: `/?t=${twisterFor(sounds[0]).id}` },
      { icon: "🎙", title: "Разговор с Оки", text: `Тема: ${topic}`, minutes: talk },
      { icon: "🛠", title: "Разбор ошибок", text: r.fixes[0] ? `Начнём с «${r.fixes[0].from}»` : `Фокус: ${CRITERIA[focus[0]].toLowerCase()}`, minutes: review },
      { icon: "🃏", title: "Карточки слов", text: "Слова из твоих ответов", minutes: words },
    ],
    weeks: [WEEK[focus[0]], WEEK[focus[1]], WEEK[week3], { title: "Пробный Speaking", text: "Полное интервью и новый замер балла" }],
  };
}

export const dateRu = (d: Date) => d.toLocaleDateString("ru-RU", { day: "numeric", month: "long", ...(d.getFullYear() !== new Date().getFullYear() && { year: "numeric" }) });
