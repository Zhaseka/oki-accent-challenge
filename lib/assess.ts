import { IPA_TO_SOUND, SOUNDS, type SoundKey } from "./sounds";
import { normalizeWord, twisterText, type Twister } from "./twisters";

export type Source = "azure" | "browser" | "demo";

export type WordResult = {
  text: string;
  accuracy: number;
  error: "None" | "Mispronunciation" | "Omission";
};

export type SoundResult = { key: SoundKey; score: number };

export type Assessment = {
  source: Source;
  score: number;
  accuracy: number;
  fluency: number;
  completeness: number;
  words: WordResult[];
  sounds: SoundResult[]; // от худшего к лучшему
  heard?: string;
};

const clamp = (x: number) => Math.max(0, Math.min(100, Math.round(x)));
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

// Без фонемной оценки (браузерный режим) звук получает средний балл слов, где он встречается.
function soundsFromWords(t: Twister, words: WordResult[]): SoundResult[] {
  const acc: Partial<Record<SoundKey, number[]>> = {};
  t.words.forEach((tw, i) => tw.sounds.forEach((k) => (acc[k] ??= []).push(words[i]?.accuracy ?? 0)));
  return sortSounds(acc);
}

function sortSounds(acc: Partial<Record<SoundKey, number[]>>): SoundResult[] {
  return (Object.keys(acc) as SoundKey[])
    .map((key) => ({ key, score: clamp(mean(acc[key]!)) }))
    .sort((a, b) => a.score - b.score);
}

/* ---------- Azure Pronunciation Assessment (настоящая фонемная оценка) ---------- */

export async function azureAvailable(): Promise<boolean> {
  try {
    const r = await fetch("/api/token?check");
    return Boolean((await r.json()).available);
  } catch {
    return false;
  }
}

type AzureWord = {
  Word: string;
  PronunciationAssessment?: { AccuracyScore: number; ErrorType: string };
  Phonemes?: { Phoneme: string; PronunciationAssessment?: { AccuracyScore: number } }[];
};

export async function assessWithAzure(t: Twister): Promise<Assessment> {
  const sdk = await import("microsoft-cognitiveservices-speech-sdk");
  const { token, region } = await fetch("/api/token").then((r) => r.json());
  const speechConfig = sdk.SpeechConfig.fromAuthorizationToken(token, region);
  speechConfig.speechRecognitionLanguage = "en-US";
  const pa = new sdk.PronunciationAssessmentConfig(
    twisterText(t),
    sdk.PronunciationAssessmentGradingSystem.HundredMark,
    sdk.PronunciationAssessmentGranularity.Phoneme,
    true,
  );
  pa.phonemeAlphabet = "IPA";
  pa.enableProsodyAssessment = true;
  const reco = new sdk.SpeechRecognizer(speechConfig, sdk.AudioConfig.fromDefaultMicrophoneInput());
  pa.applyTo(reco);

  const result = await new Promise<import("microsoft-cognitiveservices-speech-sdk").SpeechRecognitionResult>(
    (resolve, reject) => reco.recognizeOnceAsync(resolve, reject),
  ).finally(() => reco.close());

  const json = JSON.parse(result.properties.getProperty(sdk.PropertyId.SpeechServiceResponse_JsonResult) || "{}");
  const best = json.NBest?.[0];
  if (!best) throw new Error("Не расслышали. Попробуй ещё раз, чуть громче.");
  const pa0 = best.PronunciationAssessment ?? {};
  const azWords: AzureWord[] = (best.Words ?? []).filter(
    (x: AzureWord) => x.PronunciationAssessment?.ErrorType !== "Insertion",
  );

  const words: WordResult[] = t.words.map((tw, i) => {
    const az = azWords[i];
    const err = az?.PronunciationAssessment?.ErrorType;
    return {
      text: tw.text,
      accuracy: clamp(az?.PronunciationAssessment?.AccuracyScore ?? 0),
      error: !az || err === "Omission" ? "Omission" : err === "Mispronunciation" ? "Mispronunciation" : "None",
    };
  });

  const acc: Partial<Record<SoundKey, number[]>> = {};
  for (const az of azWords)
    for (const ph of az.Phonemes ?? []) {
      const key = IPA_TO_SOUND[ph.Phoneme];
      if (key) (acc[key] ??= []).push(ph.PronunciationAssessment?.AccuracyScore ?? 0);
    }
  const sounds = Object.keys(acc).length ? sortSounds(acc) : soundsFromWords(t, words);

  return {
    source: "azure",
    score: clamp(pa0.PronScore ?? 0),
    accuracy: clamp(pa0.AccuracyScore ?? 0),
    fluency: clamp(pa0.FluencyScore ?? 0),
    completeness: clamp(pa0.CompletenessScore ?? 0),
    words,
    sounds,
    heard: best.Display,
  };
}

/* ---------- Браузерный режим: Web Speech API + выравнивание по словам ---------- */

type SR = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string; confidence: number }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};

function getSR(): (new () => SR) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const browserSpeechAvailable = () => getSR() !== null;

export type BrowserSession = {
  stop: () => Promise<{ transcript: string; confidence: number; durationMs: number }>;
};

export function startBrowserRecognition(onInterim: (text: string) => void): BrowserSession {
  const SRClass = getSR();
  if (!SRClass) throw new Error("no-speech-api");
  const sr = new SRClass();
  sr.lang = "en-US";
  sr.continuous = true;
  sr.interimResults = true;
  sr.maxAlternatives = 1;

  const finals: string[] = [];
  const confs: number[] = [];
  let interim = "";
  let firstAt = 0;
  let lastAt = 0;
  let stopped = false;
  let error: string | null = null;
  let done: () => void = () => {};
  const ended = new Promise<void>((r) => (done = r));

  sr.onresult = (e) => {
    const now = performance.now();
    if (!firstAt) firstAt = now;
    lastAt = now;
    interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) {
        finals.push(r[0].transcript);
        if (r[0].confidence > 0) confs.push(r[0].confidence);
      } else interim += r[0].transcript;
    }
    onInterim([...finals, interim].join(" "));
  };
  sr.onerror = (e) => {
    if (e.error !== "no-speech" && e.error !== "aborted") error = e.error;
  };
  // Safari и Chrome иногда сами завершают сессию на паузе: перезапускаем, пока пользователь не нажал «Готово».
  sr.onend = () => {
    if (!stopped && !error) {
      try {
        sr.start();
        return;
      } catch {}
    }
    done();
  };
  sr.start();

  return {
    async stop() {
      stopped = true;
      sr.stop();
      await Promise.race([ended, new Promise((r) => setTimeout(r, 1500))]);
      if (error === "not-allowed" || error === "service-not-allowed")
        throw new Error("Нет доступа к микрофону. Разреши его в настройках браузера.");
      const transcript = [...finals, interim].join(" ").trim();
      return { transcript, confidence: confs.length ? mean(confs) : 0, durationMs: lastAt - firstAt };
    },
  };
}

function lev(a: string, b: string): number {
  const dp = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

const similarity = (a: string, b: string) => (a && b ? 1 - lev(a, b) / Math.max(a.length, b.length) : 0);

// Выравнивание эталона и распознанного текста (как в Needleman–Wunsch): совпадение по похожести, пропуск слова штрафуется.
function align(ref: string[], hyp: string[]): number[] {
  const n = ref.length;
  const m = hyp.length;
  const S = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  const B = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = 1; i <= n; i++) B[i][0] = 1;
  for (let j = 1; j <= m; j++) B[0][j] = 2;
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= m; j++) {
      const diag = S[i - 1][j - 1] + similarity(ref[i - 1], hyp[j - 1]);
      const up = S[i - 1][j];
      const left = S[i][j - 1];
      const best = Math.max(diag, up, left);
      S[i][j] = best;
      B[i][j] = best === diag ? 0 : best === up ? 1 : 2;
    }
  const out = new Array<number>(n).fill(0);
  let i = n;
  let j = m;
  while (i > 0 && j > 0) {
    if (B[i][j] === 0) {
      out[i - 1] = similarity(ref[i - 1], hyp[j - 1]);
      i--;
      j--;
    } else if (B[i][j] === 1) i--;
    else j--;
  }
  return out;
}

const WORD_CEILING = 82;

/** С какого балла слово или звук считаем чистым. У Azure фонемная оценка, там планка выше. */
export const cleanFrom = (source: Source) => (source === "azure" ? 90 : 64);

export function scoreTranscript(
  t: Twister,
  heard: { transcript: string; confidence: number; durationMs: number },
): Assessment {
  const ref = t.words.map((x) => normalizeWord(x.text));
  const hyp = heard.transcript.split(/\s+/).map(normalizeWord).filter(Boolean);
  if (!hyp.length) throw new Error("Не расслышали ни слова. Говори громче и ближе к микрофону.");

  // Узнанное слово ещё не значит чистое: распознаватель исправляет акцент сам. Поэтому совпадение даёт
  // не 100, а максимум WORD_CEILING, и чем меньше уверенность, тем ниже.
  const word = WORD_CEILING * (heard.confidence > 0 ? Math.max(0.8, 0.6 + 0.4 * heard.confidence) : 0.9);
  const sims = align(ref, hyp);
  const words: WordResult[] = t.words.map((tw, i) => {
    const s = sims[i];
    return {
      text: tw.text,
      // Квадрат делает шкалу строже: «tree» вместо «three» (похожесть 0.8) теряет больше трети балла.
      accuracy: clamp(s * s * word),
      error: s === 0 ? "Omission" : s < 0.75 ? "Mispronunciation" : "None",
    };
  });

  const said = words.filter((x) => x.error !== "Omission");
  const accuracy = clamp(mean(said.map((x) => x.accuracy)));
  const completeness = clamp((said.length / words.length) * 100);
  const wps = heard.durationMs > 300 ? hyp.length / (heard.durationMs / 1000) : 2.4;
  const fluency = clamp(100 - Math.abs(wps - 2.6) * 22);
  // Пропущенные слова считаются нулём, иначе можно прочитать половину и получить высокий балл.
  const overall = mean(words.map((x) => x.accuracy));
  const score = clamp(overall * 0.85 + fluency * 0.1 + completeness * 0.05);

  return { source: "browser", score, accuracy, fluency, completeness, words, sounds: soundsFromWords(t, words), heard: heard.transcript };
}

/* ---------- Демо-режим: браузер без распознавания речи (например, Firefox) ---------- */

export function demoAssessment(t: Twister): Assessment {
  const weak: SoundKey[] = ["th", "w", "ae"];
  const words: WordResult[] = t.words.map((tw, i) => {
    const hit = tw.sounds.some((k) => weak.includes(k));
    const accuracy = hit ? 40 + ((i * 17) % 20) : 74 + ((i * 7) % 11);
    return { text: tw.text, accuracy, error: accuracy < 60 ? "Mispronunciation" : "None" };
  });
  const accuracy = clamp(mean(words.map((x) => x.accuracy)));
  return {
    source: "demo",
    score: clamp(accuracy * 0.85 + 84 * 0.1 + 100 * 0.05),
    accuracy,
    fluency: 84,
    completeness: 100,
    words,
    sounds: soundsFromWords(t, words),
  };
}

export const worstSounds = (a: Assessment, n = 3) =>
  a.sounds.filter((s) => s.score < cleanFrom(a.source)).slice(0, n).map((s) => SOUNDS[s.key]);

/** Итог раунда: среднее арифметическое по фразам. Звуки усредняем по фразам, где они встретились. */
export function averageRound(items: Assessment[]): Assessment {
  const avg = (f: (a: Assessment) => number) => clamp(mean(items.map(f)));
  const acc: Partial<Record<SoundKey, number[]>> = {};
  for (const a of items) for (const s of a.sounds) (acc[s.key] ??= []).push(s.score);
  return {
    source: items[0].source,
    score: avg((a) => a.score),
    accuracy: avg((a) => a.accuracy),
    fluency: avg((a) => a.fluency),
    completeness: avg((a) => a.completeness),
    words: items.flatMap((a) => a.words),
    sounds: sortSounds(acc),
  };
}
