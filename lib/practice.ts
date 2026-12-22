import type { Assessment } from "./assess";
import { SOUNDS, type MouthShape, type SoundKey } from "./sounds";
import { normalizeWord } from "./twisters";

// Тренировка одного звука: слова-образцы, движение рта под запись и разбор попытки.

type Viseme = SoundKey | "shut" | "teeth" | "open" | "oh" | "rest";

const EXTRA: Record<Exclude<Viseme, SoundKey>, MouthShape> = {
  rest: { width: 0.6, open: 0.1, round: 0.1, teeth: "none", tongue: "none" },
  shut: { width: 0.6, open: 0, round: 0.1, teeth: "none", tongue: "none" },
  teeth: { width: 0.7, open: 0.14, round: 0.05, teeth: "both", tongue: "none" },
  open: { width: 0.7, open: 0.7, round: 0.05, teeth: "upper", tongue: "none" },
  oh: { width: 0.45, open: 0.45, round: 0.7, teeth: "none", tongue: "none" },
};
const shapeOf = (v: Viseme) => (v in SOUNDS ? SOUNDS[v as SoundKey].shape : EXTRA[v as keyof typeof EXTRA]);

export type Word = {
  text: string;
  ipa: string;
  /** Где в слове тренируемый звук: [начало, конец) букв. */
  at: [number, number];
  mouth: Viseme[];
  /** Что обычно слышно вместо слова и какой звук тогда получился. */
  slips: Record<string, string>;
};

const w = (text: string, ipa: string, at: [number, number], mouth: string, slips: Record<string, string> = {}): Word => ({ text, ipa, at, mouth: mouth.split(" ") as Viseme[], slips });

export const WORDS: Record<SoundKey, Word[]> = {
  th: [
    w("three", "θriː", [0, 2], "th r ee ee", { tree: "t", free: "f", sri: "s", street: "s" }),
    w("think", "θɪŋk", [0, 2], "th ih teeth teeth", { sink: "s", fink: "f", sync: "s", tink: "t", pink: "p" }),
    w("mouth", "maʊθ", [3, 5], "shut open oh th", { mouse: "s", mout: "t", mouf: "f" }),
  ],
  r: [
    w("red", "red", [0, 1], "r ae teeth", { led: "l", wed: "w", bed: "b" }),
    w("right", "raɪt", [0, 1], "r open ee teeth", { light: "l", white: "w", wide: "w" }),
    w("rarely", "ˈreəli", [0, 1], "r ae r l ee", { really: "iː" }),
  ],
  l: [
    w("leave", "liːv", [0, 1], "l ee ee v", { weave: "w" }),
    w("light", "laɪt", [0, 1], "l open ee teeth", { right: "r", write: "r", white: "w" }),
    w("low", "ləʊ", [0, 1], "l oh w", { row: "r", raw: "r", whoa: "w" }),
  ],
  w: [
    w("wild", "waɪld", [0, 1], "w open ee l teeth", { vile: "v", viled: "v" }),
    w("west", "west", [0, 1], "w ae teeth teeth", { vest: "v", best: "b" }),
    w("wine", "waɪn", [0, 1], "w open ee teeth", { vine: "v", fine: "f" }),
  ],
  v: [
    w("valley", "ˈvæli", [0, 1], "v ae l ee", { wally: "w", volley: "ɒ", ballet: "b" }),
    w("very", "ˈveri", [0, 1], "v ae r ee", { wary: "w", berry: "b", ferry: "f", fairy: "f" }),
    w("vine", "vaɪn", [0, 1], "v open ee teeth", { wine: "w", whine: "w", fine: "f" }),
  ],
  ae: [
    w("rabbits", "ˈræbɪts", [1, 2], "r ae shut ih teeth", { robots: "ɒ", rubbish: "ʌ" }),
    w("cat", "kæt", [1, 2], "teeth ae ae teeth", { cut: "ʌ", kit: "ɪ", get: "e", ket: "e", cute: "uː" }),
    w("bad", "bæd", [1, 2], "shut ae ae teeth", { bed: "e", bet: "e", bud: "ʌ", bird: "ɜː" }),
  ],
  ee: [
    w("three", "θriː", [3, 5], "th r ee ee", {}),
    w("leave", "liːv", [1, 3], "l ee ee v", { live: "ɪ", liv: "ɪ", give: "ɪ" }),
    w("sheep", "ʃiːp", [2, 4], "oh ee ee shut", { ship: "ɪ", chip: "ɪ" }),
  ],
  ih: [
    w("rabbits", "ˈræbɪts", [4, 5], "r ae shut ih teeth", {}),
    w("ship", "ʃɪp", [2, 3], "oh ih shut", { sheep: "iː", cheap: "iː" }),
    w("sit", "sɪt", [1, 2], "teeth ih teeth", { seat: "iː", set: "e", seed: "iː" }),
  ],
};

/** Форма рта в момент p (0..1) записи: плавно перетекает от звука к звуку. */
export function mouthAt(word: Word, p: number): MouthShape {
  const seq = [EXTRA.rest, ...word.mouth.map(shapeOf), EXTRA.rest];
  const x = Math.min(1, Math.max(0, p)) * (seq.length - 1);
  const i = Math.min(seq.length - 2, Math.floor(x));
  const f = x - i;
  const k = f * f * (3 - 2 * f);
  const [a, b] = [seq[i], seq[i + 1]];
  const mix = (m: number, n: number) => m + (n - m) * k;
  return { ...(k < 0.5 ? a : b), width: mix(a.width, b.width), open: mix(a.open, b.open), round: mix(a.round, b.round) };
}

/* ---------- Распознавание одного слова ---------- */

export type Heard = { text: string; confidence: number }[];

// Распознаватель пишет числа цифрами, а одинаково звучащие слова — как придётся.
const SAME: Record<string, string> = { "3": "three", write: "right", rite: "right", wright: "right", read: "red", lite: "light", lo: "low", whine: "wine", vary: "very", rabbit: "rabbits", "rabbit's": "rabbits", kat: "cat" };
const tidy = (s: string) => {
  const x = s.toLowerCase().trim();
  return SAME[x] ?? SAME[normalizeWord(x)] ?? normalizeWord(x);
};

type Rec = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string; confidence: number }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};

/** Слушает одно слово: само останавливается на паузе или через 6 секунд. Пустой ответ значит, что ничего не расслышали. */
export function hearWord(): { heard: Promise<Heard>; stop: () => void } {
  const win = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
  const Ctor = (win.SpeechRecognition ?? win.webkitSpeechRecognition)!;
  const sr = new Ctor();
  sr.lang = "en-US";
  sr.continuous = false;
  sr.interimResults = false;
  sr.maxAlternatives = 5;
  const stop = () => {
    try {
      sr.stop();
    } catch {}
  };
  const heard = new Promise<Heard>((resolve, reject) => {
    let got: Heard = [];
    let hard: ReturnType<typeof setTimeout>;
    const soft = setTimeout(() => {
      stop();
      // Safari иногда не присылает onend: не ждём его бесконечно.
      hard = setTimeout(() => resolve(got), 1500);
    }, 6000);
    const end = (f: () => void) => {
      clearTimeout(soft);
      clearTimeout(hard);
      f();
    };
    sr.onresult = (e) => {
      got = Array.from(e.results[0], (a) => ({ text: a.transcript, confidence: a.confidence }));
      stop();
    };
    sr.onerror = (e) => {
      if (/not-allowed|service/.test(e.error)) end(() => reject(new Error("Нет доступа к микрофону. Разреши его в настройках браузера.")));
      else if (e.error === "network") end(() => reject(new Error("Распознавание речи не отвечает. Проверь интернет.")));
    };
    sr.onend = () => end(() => resolve(got));
    sr.start();
  });
  return { heard, stop };
}

/* ---------- Разбор попытки ---------- */

export type MouthCheck = { label: string; ok: boolean };
export type Attempt = {
  word: string;
  score: number;
  voice: number;
  /** null — камера лица не видела, балл только за голос. */
  mouth: number | null;
  heard: string;
  /** Звук, который прозвучал вместо нужного, если его удалось опознать. */
  slip?: string;
  clean: boolean;
  rules: MouthCheck[];
  demo: boolean;
};

// Та же строгость, что в челлендже: узнанное слово даёт не больше 82.
const CEILING = 82;

export function judgeHeard(word: Word, heard: Heard): Pick<Attempt, "voice" | "heard" | "slip" | "clean"> {
  const first = heard[0]?.text.trim() ?? "";
  const place = heard.findIndex((h) => h.text.split(/\s+/).some((x) => tidy(x) === word.text));
  const slip = first.split(/\s+/).map((x) => word.slips[tidy(x)]).find(Boolean);
  if (place === 0) {
    const c = heard[0].confidence;
    // Рядом с верным словом стоял типичный промах: звук был на грани.
    const near = heard.slice(1, 3).some((h) => word.slips[tidy(h.text)]);
    return { voice: Math.round(CEILING * (c > 0 ? Math.max(0.8, 0.6 + 0.4 * c) : 0.9) - (near ? 8 : 0)), heard: first, clean: true };
  }
  if (place > 0) return { voice: 56 - place * 4, heard: first, slip, clean: false };
  return { voice: slip ? 30 : 18, heard: first, slip, clean: false };
}

export const judgeAzure = (key: SoundKey, a: Assessment): Pick<Attempt, "voice" | "heard" | "slip" | "clean"> => {
  const voice = a.sounds.find((s) => s.key === key)?.score ?? a.accuracy;
  return { voice, heard: (a.heard ?? "").replace(/[.?!]/g, ""), clean: voice >= 80 };
};

export const total = (voice: number, mouth: number | null) => Math.round(mouth === null ? voice : voice * 0.7 + mouth * 0.3);

export type Change = { label: string; vars?: Record<string, string>; ok: boolean; was?: boolean };

/** Что вышло, что нет и что изменилось с прошлой попытки того же слова. */
export function compare(key: SoundKey, now: Attempt, before?: Attempt): Change[] {
  const ipa = SOUNDS[key].ipa;
  const voice: Change = now.clean
    ? { label: "слово узнали: «{word}»", vars: { word: now.word }, ok: true, was: before?.clean }
    : now.slip
      ? { label: "вместо /{ipa}/ слышно /{slip}/, как в «{heard}»", vars: { ipa, slip: now.slip, heard: now.heard }, ok: false, was: before?.clean }
      : { label: "услышали «{heard}» вместо «{word}»", vars: { heard: now.heard, word: now.word }, ok: false, was: before?.clean };
  return [voice, ...now.rules.map((x) => ({ ...x, was: before?.rules.find((y) => y.label === x.label)?.ok }))];
}
