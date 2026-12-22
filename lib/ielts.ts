import { normalizeWord } from "./twisters";

// Ориентировочная оценка ответа в шкале IELTS Speaking. Это не официальный балл: в браузере есть только текст,
// который услышал распознаватель, его уверенность и время. По ним честно видно темп, паузы, запас слов и часть ошибок.

export const QUESTIONS = [
  { q: "Do you work, or are you a student?", topic: "Работа и учёба", hint: "Скажи, чем занимаешься и что в этом нравится" },
  { q: "What do you usually do in your free time?", topic: "Свободное время", hint: "Назови два занятия и объясни, почему они" },
  { q: "Can you describe the place where you live?", topic: "Дом", hint: "Город или район, что рядом, что бы ты изменил(а)" },
  { q: "What kind of music do you like to listen to?", topic: "Музыка", hint: "Жанр, когда слушаешь, любимый артист" },
  { q: "Do you prefer mornings or evenings? Why?", topic: "Распорядок", hint: "Выбери одно и приведи пример из своего дня" },
  { q: "How often do you use your phone, and what for?", topic: "Технологии", hint: "Часы в день, приложения, что мешает" },
  { q: "What food do people in your country like to eat?", topic: "Еда", hint: "Блюдо, из чего оно, нравится ли тебе" },
  { q: "Where would you like to travel next, and why?", topic: "Путешествия", hint: "Место, с кем, что хочешь увидеть" },
];

export const MIN_SECONDS = 20;
export const MAX_ANSWER_SECONDS = 60;

export type CriterionKey = "fluency" | "lexical" | "grammar" | "pronunciation";
export const CRITERIA: Record<CriterionKey, string> = {
  fluency: "Беглость",
  lexical: "Словарный запас",
  grammar: "Грамматика",
  pronunciation: "Произношение",
};

export type Fix = { from: string; to: string; why: string };
export type SpeakingResult = {
  band: number;
  criteria: Record<CriterionKey, number>;
  native: number; // похожесть на носителя, 0..100
  wpm: number;
  words: number;
  longestPause: number;
  tips: { key: CriterionKey; text: string }[];
  fixes: Fix[];
  transcript: string;
  demo: boolean;
};

export type HeardAnswer = {
  transcript: string;
  confidence: number; // 0, если браузер её не отдаёт
  seconds: number;
  longestPause: number;
};

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const half = (x: number) => Math.round(x * 2) / 2;

// Линейная интерполяция по точкам [значение, балл].
function scale(points: [number, number][], x: number): number {
  if (x <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i];
    const [x0, y0] = points[i - 1];
    if (x <= x1) return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
  }
  return points[points.length - 1][1];
}

/** Балл челленджа (0–100) → ориентир по критерию Pronunciation. */
export const pronunciationBand = (score: number) =>
  half(scale([[0, 3], [30, 4], [45, 5], [60, 6], [75, 7], [90, 8], [98, 8.5]], score));

/** Похожесть на носителя: чистота слов важнее темпа, пропуски уже учтены в точности. */
export const nativeLikeness = (accuracy: number, fluency: number) => Math.round(clamp(accuracy * 0.7 + fluency * 0.3, 1, 99));

const BASIC = new Set(
  "a an the i you he she it we they me him her us them my your his its our their this that these those is am are was were be been being do does did have has had will would can could should may might must not no yes and or but so because if when where what who why how to of in on at for from with by about as into up down out over after before then than there here very really just also too like want need go going goes went get got make made take come see look know think say said tell time day year people man woman thing things work job student school home house city country place live good bad big small new old nice great lot many much more most some any all every one two three first last always usually sometimes often never now today free friend friends family music food eat play watch read listen use phone well okay".split(" "),
);
const LINKERS = /\b(because|although|though|while|whereas|which|who|that's why|if|unless|since|so that|however|for example|for instance|actually|personally|as well as|instead|even though|when|whenever)\b/gi;

// Только ошибки, которые видно без разбора предложения. Ложная поправка хуже пропущенной,
// поэтому перед he/she исключаем вопросы и конструкции вида «does she like», «let him go».
const NO_AUX = "(?<!\\b(?:does|did|do|can|could|will|would|should|may|might|must|let|make|see|help)\\s)";
const THIRD: Record<string, string> = { have: "has", go: "goes", like: "likes", want: "wants", work: "works", live: "lives", play: "plays", make: "makes" };
const PLURAL: Record<string, string> = { is: "are", was: "were", has: "have", likes: "like", goes: "go" };
const same = (map: Record<string, string>) => (_: string, who: string, verb: string) => `${who} ${map[verb.toLowerCase()]}`;

const RULES: { re: RegExp; to: string | ((m: string, a: string, b: string) => string); why: string }[] = [
  { re: /\bi am agree\b/i, to: "I agree", why: "agree уже глагол, am не нужен" },
  { re: /\bi very (like|love|enjoy)\b/i, to: "I really $1", why: "перед глаголом ставим really, а не very" },
  { re: /\b(he|she|it) don't\b/i, to: "$1 doesn't", why: "с he, she, it нужно doesn't" },
  { re: new RegExp(`${NO_AUX}\\b(he|she) (have|go|like|want|work|live|play|make)\\b`, "i"), to: same(THIRD), why: "с he и she глагол меняется: has, likes, goes" },
  { re: /\b(people) (is|was|has|likes|goes)\b/i, to: same(PLURAL), why: "people — множественное число" },
  { re: /\bmore (better|easier|bigger|cheaper|faster)\b/i, to: "$1", why: "это уже сравнительная форма, more лишнее" },
  { re: /\b(information|advice|homework|equipment)s\b/i, to: "$1", why: "это слово не бывает во множественном числе" },
  { re: /\bin (monday|tuesday|wednesday|thursday|friday|saturday|sunday)(s?)\b/i, to: "on $1$2", why: "с днями недели предлог on" },
  { re: /\bi can to\b/i, to: "I can", why: "после can глагол без to" },
  { re: /\bdepends of\b/i, to: "depends on", why: "depend всегда с on" },
  { re: /\blisten (music|songs|podcasts)\b/i, to: "listen to $1", why: "listen всегда с to" },
  { re: /\bit(?:'s| is) depends\b/i, to: "it depends", why: "depends уже глагол, is не нужен" },
];

export function findFixes(text: string): Fix[] {
  const out: Fix[] = [];
  for (const r of RULES) {
    const m = r.re.exec(text);
    // Замену делаем по всему тексту, иначе проверка слова слева теряет контекст.
    if (m) out.push({ from: m[0], to: typeof r.to === "string" ? m[0].replace(new RegExp(r.re.source, "i"), r.to) : r.to(m[0], m[1], m[2]), why: r.why });
  }
  return out;
}

/** challengeScore — балл из скороговорки, если человек её уже проходил: он точнее говорит о произношении. */
export function assessAnswer(a: HeardAnswer, challengeScore: number | null, demo = false): SpeakingResult {
  const words = a.transcript.split(/\s+/).map(normalizeWord).filter(Boolean);
  const n = words.length;
  if (n < 5) throw new Error("Слишком короткий ответ. Скажи хотя бы пару предложений.");
  const seconds = Math.max(a.seconds, 3);
  const wpm = Math.round((n / seconds) * 60);

  // Беглость: темп, длинные паузы, повторы подряд.
  const repeats = words.filter((w, i) => i > 0 && w === words[i - 1]).length;
  let fluency = scale([[30, 3.5], [60, 4.5], [90, 5.5], [115, 6.5], [135, 7.5], [155, 8.5], [200, 8], [240, 7]], wpm);
  fluency -= clamp((a.longestPause - 1.5) * 0.35, 0, 1.5) + clamp((repeats / n) * 10, 0, 1);

  // Запас слов: сколько слов вне самых простых и насколько они разные.
  const uniq = new Set(words);
  const rich = [...uniq].filter((w) => w.length > 3 && !BASIC.has(w)).length;
  const lexical = scale([[0, 3.5], [4, 4.5], [10, 5.5], [17, 6.5], [24, 7.5], [32, 8.5]], rich) - (uniq.size / n < 0.5 ? 0.5 : 0);

  // Грамматика: связки и придаточные поднимают, типичные ошибки опускают.
  const fixes = findFixes(a.transcript);
  const linkers = new Set((a.transcript.match(LINKERS) ?? []).map((x) => x.toLowerCase())).size;
  const grammar = scale([[0, 4.5], [1, 5.5], [2, 6], [3, 6.5], [5, 7.5], [7, 8]], linkers) - fixes.length * 0.5;

  const fromConfidence = a.confidence > 0 ? scale([[0.5, 4], [0.7, 5], [0.8, 5.5], [0.88, 6.5], [0.94, 7.5], [0.98, 8]], a.confidence) : 5.5;
  const pronunciation =
    challengeScore === null ? fromConfidence : (pronunciationBand(challengeScore) * 2 + fromConfidence) / 3;

  // Короткий ответ не показывает уровень: на экзамене за него тоже не поставят высокий балл.
  const cap = scale([[5, 4], [15, 5], [30, 6.5], [50, 8], [70, 9]], n);
  const c = (x: number) => half(clamp(Math.min(x, cap), 3, 8.5));
  const criteria = { fluency: c(fluency), lexical: c(lexical), grammar: c(grammar), pronunciation: c(pronunciation) };
  // Как в IELTS: среднее четырёх критериев до ближайшей половины.
  const band = half((criteria.fluency + criteria.lexical + criteria.grammar + criteria.pronunciation) / 4);

  const advice: Record<CriterionKey, string> = {
    fluency:
      a.longestPause > 2.5
        ? `Самая длинная пауза — ${a.longestPause.toFixed(1)} с. Держи наготове «Well, let me think…»`
        : wpm < 110
          ? `Темп ${wpm} слов в минуту, носители говорят 130–160. Отвечай целыми фразами, а не словами`
          : `Темп ${wpm} слов в минуту — близко к носителю`,
    lexical: rich < 8 ? "Много простых слов. Замени good на enjoyable, a lot of на plenty of" : `${rich} слов выше базовых. Добавь устойчивые сочетания`,
    grammar:
      fixes.length > 0
        ? "Есть типичные ошибки, они разобраны ниже"
        : linkers < 2
          ? "Соединяй мысли: because, although, which"
          : "Связки есть. Следующий шаг — условные предложения с would",
    pronunciation:
      challengeScore === null ? "Пройди скороговорку: она покажет, какие звуки тебя выдают" : `В скороговорке у тебя ${challengeScore} из 100`,
  };
  const tips = (Object.keys(criteria) as CriterionKey[])
    .sort((x, y) => criteria[x] - criteria[y])
    .map((key) => ({ key, text: advice[key] }));

  const bandShare = (x: number) => ((x - 3) / 6) * 100;
  return {
    band,
    criteria,
    native: Math.round(clamp(bandShare(criteria.pronunciation) * 0.6 + bandShare(criteria.fluency) * 0.4, 1, 99)),
    wpm,
    words: n,
    longestPause: a.longestPause,
    tips,
    fixes,
    transcript: a.transcript,
    demo,
  };
}

export const DEMO_ANSWER =
  "Well I am a student and I study computer science at university. I very like my programme because we build real projects. My brother works in a bank, so he don't understand my schedule. In my free time I usually watch series in English, which helps me with listening, although speaking is still difficult for me.";
