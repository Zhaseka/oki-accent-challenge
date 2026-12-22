import { cleanFrom, worstSounds, type Assessment } from "./assess";
import type { SoundKey } from "./sounds";

// Уровень произношения в привычной шкале A1–C1. Это ориентир по прочитанным фразам,
// а не полный тест языка: грамматику и словарь мы здесь не проверяем.
export const LEVELS = ["A1", "A2", "B1", "B2", "C1"] as const;
export type Level = (typeof LEVELS)[number];

export const LEVEL_TEXT: Record<Level, { name: string; text: string }> = {
  A1: { name: "Начальный", text: "Отдельные слова уже понятны" },
  A2: { name: "Элементарный", text: "Тебя поймут в кафе и в поездке" },
  B1: { name: "Средний", text: "Тебя понимают, хотя акцент слышно" },
  B2: { name: "Уверенный", text: "Говоришь чисто, мешают пара звуков" },
  C1: { name: "Продвинутый", text: "Звучишь почти как носитель" },
};

export const levelFor = (score: number): Level => (score >= 83 ? "C1" : score >= 72 ? "B2" : score >= 55 ? "B1" : score >= 36 ? "A2" : "A1");

/** Доля слов, которые прозвучали чисто, 0–100. Распознаватель сам исправляет мелочи, поэтому чужое слово — сильный сигнал. */
const cleanShare = (a: Assessment) => (a.words.filter((w) => w.accuracy >= cleanFrom(a.source)).length / a.words.length) * 100;

/** Похожесть на носителя: важнее всего, сколько слов прозвучало чисто. */
export const nativeLikeness = (a: Assessment) => Math.round(Math.min(99, Math.max(1, cleanShare(a) * 0.5 + a.accuracy * 0.35)));

export type TestResult = {
  score: number;
  level: Level;
  native: number;
  weak: SoundKey[];
  phrases: { id: string; score: number }[];
  demo: boolean;
};

// Сложная фраза говорит об уровне больше, чем простая.
const WEIGHTS = [0.25, 0.35, 0.4];

export function combine(items: { id: string; a: Assessment }[]): TestResult {
  const avg = (f: (a: Assessment) => number) => items.reduce((s, x, i) => s + f(x.a) * WEIGHTS[i], 0) / WEIGHTS.slice(0, items.length).reduce((a, b) => a + b, 0);
  const score = Math.round(avg((a) => a.score * 0.7 + cleanShare(a) * 0.82 * 0.3));

  // Слабые звуки собираем по всем фразам: средний балл каждого звука.
  const all: Partial<Record<SoundKey, number[]>> = {};
  for (const { a } of items) for (const s of a.sounds) (all[s.key] ??= []).push(s.score);
  const sounds = (Object.keys(all) as SoundKey[])
    .map((key) => ({ key, score: all[key]!.reduce((x, y) => x + y, 0) / all[key]!.length }))
    .sort((x, y) => x.score - y.score);

  return {
    score,
    level: levelFor(score),
    native: Math.round(avg(nativeLikeness)),
    weak: worstSounds({ ...items[0].a, sounds }).map((s) => s.key),
    phrases: items.map((x) => ({ id: x.id, score: x.a.score })),
    demo: items.some((x) => x.a.source === "demo"),
  };
}
