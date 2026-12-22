// Звуки, на которых чаще всего спотыкаются русско- и казахоязычные ученики,
// и эвристическая «правильная» форма рта для каждого в терминах MediaPipe blendshapes.
// Это не чтение по губам: звук находит ошибку, камера только помогает поставить рот.

export type SoundKey = "th" | "r" | "l" | "w" | "v" | "ae" | "ee" | "ih";

export type Feature = "jawOpen" | "pucker" | "funnel" | "smile" | "stretch" | "rollLower";

export type Rule = { feature: Feature; min: number; max: number; label: string };

export type MouthShape = {
  width: number; // 0..1 ширина губ
  open: number; // 0..1 раскрытие
  round: number; // 0..1 округлость (трубочка)
  teeth: "none" | "upper" | "both";
  tongue: "none" | "between";
  lipUnderTeeth?: boolean;
};

export type Sound = {
  key: SoundKey;
  /** То, чего камера не видит: MediaPipe не отслеживает язык и голос. Проверяет сам человек. */
  self?: string;
  ipa: string;
  example: string;
  title: string;
  tip: string;
  rules: Rule[];
  shape: MouthShape;
};

export const SOUNDS: Record<SoundKey, Sound> = {
  th: {
    key: "th",
    ipa: "θ",
    example: "three",
    title: "Звук th",
    self: "язык между зубами",
    tip: "Кончик языка между зубами, мягко выдыхай. Не «с» и не «ф».",
    rules: [
      { feature: "jawOpen", min: 0.06, max: 0.35, label: "рот приоткрыт" },
      { feature: "pucker", min: 0, max: 0.25, label: "губы не трубочкой" },
    ],
    shape: { width: 0.7, open: 0.3, round: 0.1, teeth: "both", tongue: "between" },
  },
  r: {
    key: "r",
    ipa: "r",
    example: "rarely",
    title: "Английский r",
    self: "язык ничего не касается",
    tip: "Губы чуть вперёд и округлены, язык ничего не касается. Не рычи, как в русском «р».",
    rules: [
      { feature: "pucker", min: 0.2, max: 0.75, label: "губы вперёд" },
      { feature: "funnel", min: 0.1, max: 0.6, label: "губы округлены" },
      { feature: "jawOpen", min: 0.03, max: 0.3, label: "рот слегка открыт" },
    ],
    shape: { width: 0.45, open: 0.3, round: 0.6, teeth: "none", tongue: "none" },
  },
  l: {
    key: "l",
    ipa: "l",
    example: "leave",
    title: "Светлый l",
    self: "кончик языка за верхними зубами",
    tip: "Рот приоткрыт, кончик языка упирается в бугорок за верхними зубами.",
    rules: [
      { feature: "jawOpen", min: 0.12, max: 0.45, label: "рот приоткрыт" },
      { feature: "pucker", min: 0, max: 0.2, label: "губы расслаблены" },
    ],
    shape: { width: 0.65, open: 0.45, round: 0.15, teeth: "upper", tongue: "none" },
  },
  w: {
    key: "w",
    ipa: "w",
    example: "wild",
    title: "Звук w",
    tip: "Губы трубочкой, как для «у», и быстро раскрой. Зубы губ не касаются, это не «в».",
    rules: [
      { feature: "pucker", min: 0.45, max: 1, label: "губы трубочкой" },
      { feature: "funnel", min: 0.15, max: 1, label: "губы вытянуты" },
      { feature: "jawOpen", min: 0, max: 0.2, label: "челюсть почти закрыта" },
    ],
    shape: { width: 0.3, open: 0.25, round: 1, teeth: "none", tongue: "none" },
  },
  v: {
    key: "v",
    ipa: "v",
    example: "valley",
    title: "Звук v",
    self: "горло вибрирует",
    tip: "Верхние зубы легко касаются нижней губы, голос звучит. Губы не вытягивай.",
    rules: [
      { feature: "rollLower", min: 0.15, max: 1, label: "нижняя губа под зубами" },
      { feature: "pucker", min: 0, max: 0.25, label: "губы не трубочкой" },
      { feature: "jawOpen", min: 0, max: 0.2, label: "челюсть почти закрыта" },
    ],
    shape: { width: 0.7, open: 0.15, round: 0, teeth: "upper", tongue: "none", lipUnderTeeth: true },
  },
  ae: {
    key: "ae",
    ipa: "æ",
    example: "rabbits",
    title: "Широкий æ",
    tip: "Рот широко открыт и растянут. Звук между «а» и «э», как в «cat».",
    rules: [
      { feature: "jawOpen", min: 0.35, max: 0.85, label: "рот широко открыт" },
      { feature: "stretch", min: 0.08, max: 0.7, label: "уголки в стороны" },
    ],
    shape: { width: 0.85, open: 0.75, round: 0, teeth: "both", tongue: "none" },
  },
  ee: {
    key: "ee",
    ipa: "iː",
    example: "three",
    title: "Долгий ee",
    tip: "Широкая улыбка, звук длинный: «ии». Не обрывай его.",
    rules: [
      { feature: "smile", min: 0.3, max: 1, label: "улыбка" },
      { feature: "jawOpen", min: 0, max: 0.2, label: "челюсть почти закрыта" },
    ],
    shape: { width: 1, open: 0.18, round: 0, teeth: "both", tongue: "none" },
  },
  ih: {
    key: "ih",
    ipa: "ɪ",
    example: "rabbits",
    title: "Краткий i",
    tip: "Губы расслаблены, звук короткий, между «и» и «ы». Не улыбайся.",
    rules: [
      { feature: "smile", min: 0, max: 0.25, label: "без улыбки" },
      { feature: "jawOpen", min: 0.05, max: 0.28, label: "рот слегка открыт" },
    ],
    shape: { width: 0.6, open: 0.28, round: 0.05, teeth: "upper", tongue: "none" },
  },
};

// IPA из Azure Pronunciation Assessment → наш ключ звука.
export const IPA_TO_SOUND: Record<string, SoundKey> = {
  "θ": "th",
  "ð": "th",
  "r": "r",
  "ɹ": "r",
  "l": "l",
  "w": "w",
  "v": "v",
  "æ": "ae",
  "i": "ee",
  "iː": "ee",
  "ɪ": "ih",
};

type Blendshape = { categoryName: string; score: number };

export function featuresFrom(categories: Blendshape[]): Record<Feature, number> {
  const b: Record<string, number> = {};
  for (const c of categories) b[c.categoryName] = c.score;
  const avg = (a: string, c: string) => ((b[a] ?? 0) + (b[c] ?? 0)) / 2;
  return {
    jawOpen: b.jawOpen ?? 0,
    pucker: b.mouthPucker ?? 0,
    funnel: b.mouthFunnel ?? 0,
    smile: avg("mouthSmileLeft", "mouthSmileRight"),
    stretch: avg("mouthStretchLeft", "mouthStretchRight"),
    rollLower: b.mouthRollLower ?? 0,
  };
}

// 1 внутри диапазона, линейно падает до 0 на расстоянии 0.3 от него.
export function ruleScore(rule: Rule, value: number): number {
  if (value >= rule.min && value <= rule.max) return 1;
  const dist = value < rule.min ? rule.min - value : value - rule.max;
  return Math.max(0, 1 - dist / 0.3);
}

export function matchSound(sound: Sound, f: Record<Feature, number>) {
  const perRule = sound.rules.map((r) => ({ rule: r, score: ruleScore(r, f[r.feature]) }));
  const total = perRule.reduce((s, r) => s + r.score, 0) / perRule.length;
  return { total, perRule };
}
