import type { Lang } from "./i18n";
import { store } from "./store";

// Голос Оки. Реплики записаны заранее. Браузер разрешает звук только после первого касания,
// а во время записи кот молчит, чтобы распознаватель не услышал его вместо человека.
export const LINES = {
  hello: "Привет, я Оки! Прочитаешь мне скороговорку?",
  thirty: "Мяу! Тридцать секунд, и узнаешь свой акцент",
  bet: "Спорим, язык запутается с первого раза?",
  stay: "Эй, не уходи! Всего одна фраза!",
  tickle: "Мур! Щекотно!",
  pet: "Хватит меня гладить, пошли заниматься!",
  duel: "Тебя вызвали на дуэль! Покажем класс?",
  wow: "Вау! Вот это звук! Кидай вызов другу!",
  good: "Хорошо! Ещё пара попыток, и будет совсем чисто",
  retry: "Не грусти! Давай ещё разок, помедленнее",
  deaf: "Ой, не слышу тебя! Подвинься поближе",
  back: "О, ты снова тут! Продолжим?",
  test: "Прочитай мне три фразы, и я скажу, на каком уровне ты звучишь!",
  plan: "Ура, твой план готов!",
} as const;
export type LineId = keyof typeof LINES;

const MUTED = "oki-muted";
let ctx: AudioContext | null = null;
let analyser: AnalyserNode | null = null;
let data: Uint8Array<ArrayBuffer> | null = null;
let current: AudioBufferSourceNode | null = null;
let token = 0;
const buffers = new Map<string, Promise<AudioBuffer>>();

export const isMuted = () => store.get(MUTED) === "1";
export function setMuted(m: boolean) {
  store.set(MUTED, m ? "1" : "");
  if (m) hush();
}

/** Вызывать из обработчика касания: иначе браузер не даст играть звук. */
export function unlock() {
  if (!ctx) {
    ctx = new AudioContext();
    analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    data = new Uint8Array(new ArrayBuffer(analyser.fftSize));
    analyser.connect(ctx.destination);
  }
  void ctx.resume().catch(() => {});
}

export async function speak(id: LineId, lang: Lang) {
  const mine = ++token;
  const file = lang === "kk" ? `kk/${id}` : id;
  stopCurrent();
  if (!ctx || !analyser || isMuted()) return;
  void ctx.resume().catch(() => {});
  try {
    if (!buffers.has(file)) {
      const c = ctx;
      const p = fetch(`/voice/${file}.mp3`).then((r) => r.arrayBuffer()).then((b) => c.decodeAudioData(b));
      p.catch(() => buffers.delete(file));
      buffers.set(file, p);
    }
    const buffer = await buffers.get(file)!;
    // Пока файл грузился, могла начаться запись или другая реплика.
    if (mine !== token) return;
    current = ctx.createBufferSource();
    current.buffer = buffer;
    current.connect(analyser);
    const node = current;
    node.onended = () => {
      if (current === node) current = null;
    };
    node.start();
  } catch {
    // Без звука кот всё равно говорит в облачке.
  }
}

function stopCurrent() {
  try {
    current?.stop();
  } catch {}
  current = null;
}

export function hush() {
  token++;
  stopCurrent();
}

/** Замолчать и отпустить звук на время записи: на iPhone он мешает распознаванию речи. */
export function rest() {
  hush();
  void ctx?.suspend().catch(() => {});
}

/** Громкость голоса сейчас, 0..1, или null, когда кот молчит. По ней открывается рот. */
export function voiceLevel(): number | null {
  if (!current || !analyser || !data) return null;
  analyser.getByteTimeDomainData(data);
  let sum = 0;
  for (const x of data) sum += ((x - 128) / 128) ** 2;
  return Math.min(1, Math.sqrt(sum / data.length) * 7.5);
}
