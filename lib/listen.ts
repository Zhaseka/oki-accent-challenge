import type { Heard } from "./practice";

// Слушает короткую фразу «Say three again». Одиночное слово браузер почти никогда не возвращает
// (в проверке узнал 5 слов из 21), а в середине фразы то же слово узнаёт почти всегда.

type Alts = ArrayLike<{ transcript: string; confidence: number }> & { isFinal: boolean };
type Rec = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start(track?: MediaStreamTrack): void;
  stop(): void;
  onaudiostart: (() => void) | null;
  onresult: ((e: { results: ArrayLike<Alts> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};

export type Take = {
  heard: Heard;
  /** Был ли голос. undefined — свой поток микрофона открыть нельзя, поэтому не знаем. */
  spoke?: boolean;
  /** Когда человек говорил, по часам performance.now(). */
  span?: [number, number];
  /** Запись голоса. Остаётся в браузере. */
  clip?: Blob;
};

type Hooks = { onReady: () => void; onThink: () => void; onText: (text: string) => void; onLevel: (level: number) => void };

const LIMIT = 9000;
// Речь сразу после включения микрофона распознавание теряет, с тишиной в полсекунды перед ней узнаёт стабильно.
const WARMUP = 550;
// Текст отстаёт от голоса: если фраза ещё не дослушана, после тишины ждём дольше, иначе слово обрежется.
const PAUSE = 1000;
const PATIENCE = 2400;
const whole = (text: string) => /\b(again|game)\b/i.test(text);

// На телефоне микрофон достаётся кому-то одному: свой поток оставил бы распознавание без звука.
const phone = () => /iPhone|iPad|iPod|Android/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

function recognizer(): Rec {
  const win = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
  const sr = new (win.SpeechRecognition ?? win.webkitSpeechRecognition)!();
  sr.lang = "en-US";
  sr.continuous = true;
  sr.interimResults = true;
  sr.maxAlternatives = 5;
  return sr;
}

function read(results: ArrayLike<Alts>): Heard {
  const parts = Array.from(results);
  if (!parts.length) return [];
  const lead = parts.slice(0, -1).map((p) => p[0].transcript).join(" ");
  return Array.from(parts[parts.length - 1], (a) => ({ text: `${lead} ${a.transcript}`.trim(), confidence: a.confidence }));
}

// Одно «say» без слова — это не ответ.
const useful = (heard: Heard) => heard.filter((h) => !/^\W*(say|said|again|a|i)?\W*$/i.test(h.text));

/** Живое распознавание иногда срывается. Запись уже есть, поэтому даём её послушать ещё раз, а человека не просим повторять. */
async function relisten(clip: Blob, from: number): Promise<Heard> {
  const ctx = new AudioContext();
  try {
    const buffer = await ctx.decodeAudioData(await clip.arrayBuffer());
    const out = ctx.createMediaStreamDestination();
    const quiet = ctx.createConstantSource();
    quiet.offset.value = 0;
    quiet.connect(out);
    quiet.start();
    const voice = ctx.createBufferSource();
    voice.buffer = buffer;
    voice.connect(out);
    const sr = recognizer();
    return await new Promise<Heard>((resolve) => {
      let heard: Heard = [];
      const done = () => {
        clearTimeout(cap);
        sr.onend = sr.onresult = sr.onerror = sr.onaudiostart = null;
        resolve(useful(heard));
      };
      const cap = setTimeout(done, buffer.duration * 1000 + 5000);
      sr.onaudiostart = () => voice.start(ctx.currentTime + WARMUP / 1000, Math.min(from, buffer.duration / 2));
      voice.onended = () => setTimeout(() => sr.stop(), 2000);
      sr.onresult = (e) => {
        heard = read(e.results);
        if (whole(heard[0]?.text ?? "")) setTimeout(() => sr.stop(), 1000);
      };
      sr.onend = done;
      sr.start(out.stream.getAudioTracks()[0]);
    });
  } catch {
    return [];
  } finally {
    void ctx.close();
  }
}

export function listen({ onReady, onThink, onText, onLevel }: Hooks): { take: Promise<Take>; stop: () => void } {
  const sr = recognizer();
  let ended = false;
  let offline = false;

  let stream: MediaStream | null = null;
  let ctx: AudioContext | null = null;
  let recorder: MediaRecorder | null = null;
  const chunks: Blob[] = [];
  let raf = 0;
  let ready = false;
  let readyAt = 0;
  let stopping = false;
  let settled = false;
  let restarts = 0;
  let first = 0;
  let last = 0;
  let heard: Heard = [];
  let pause: ReturnType<typeof setTimeout> | undefined;
  let limit: ReturnType<typeof setTimeout> | undefined;
  let resolve!: (t: Take) => void;
  let reject!: (e: Error) => void;
  const take = new Promise<Take>((a, b) => ((resolve = a), (reject = b)));

  function release() {
    settled = true;
    cancelAnimationFrame(raf);
    clearTimeout(pause);
    clearTimeout(limit);
    sr.onend = sr.onresult = sr.onerror = sr.onaudiostart = null;
    stream?.getTracks().forEach((x) => x.stop());
    void ctx?.close();
  }

  async function finish() {
    if (settled) return;
    settled = true;
    if (recorder && recorder.state !== "inactive") {
      const r = recorder;
      await new Promise<void>((done) => {
        r.onstop = () => done();
        r.stop();
      });
    }
    const own = Boolean(ctx);
    release();
    const clip = first && chunks.length ? new Blob(chunks, { type: chunks[0].type }) : undefined;
    heard = useful(heard);
    if (!heard.length && clip) {
      onThink();
      heard = await relisten(clip, Math.max(0, (first - readyAt) / 1000 - 0.4));
    }
    if (!heard.length && offline) return reject(new Error("Распознавание речи не отвечает. Проверь интернет."));
    resolve({ heard, spoke: own ? last > 0 : undefined, span: first ? [first, last] : undefined, clip });
  }

  function fail(text: string) {
    if (settled) return;
    release();
    reject(new Error(text));
  }

  function stop() {
    if (stopping || settled) return;
    stopping = true;
    clearTimeout(pause);
    clearTimeout(limit);
    if (ended) return void finish();
    try {
      sr.stop();
    } catch {}
    // Итоговый текст приходит чуть позже остановки, а Safari иногда не присылает onend совсем.
    limit = setTimeout(() => void finish(), 1500);
  }

  function markReady() {
    if (ready || settled) return;
    ready = true;
    readyAt = performance.now();
    clearTimeout(limit);
    recorder?.start(200);
    limit = setTimeout(stop, LIMIT);
    onReady();
  }

  // Зависший микрофон не должен оставить кнопку нажатой навсегда. На телефоне время уходит ещё и на вопрос о доступе.
  function guard(ms: number) {
    limit = setTimeout(() => {
      try {
        sr.stop();
      } catch {}
      fail("Микрофон молчит. Проверь, тот ли микрофон выбран в браузере, и говори ближе к нему.");
    }, ms);
  }

  function begin() {
    ended = false;
    const track = stream?.getAudioTracks()[0];
    if (track) sr.start(track);
    else sr.start();
  }

  sr.onaudiostart = () => void setTimeout(markReady, WARMUP);
  sr.onresult = (e) => {
    markReady();
    heard = read(e.results);
    if (!heard.length) return;
    onText(heard[0].text);
    clearTimeout(pause);
    if (!stopping) pause = setTimeout(stop, whole(heard[0].text) ? 700 : PATIENCE);
  };
  sr.onerror = (e) => {
    if (/not-allowed|service/.test(e.error)) fail("Нет доступа к микрофону. Разреши его в настройках браузера.");
    else if (e.error === "audio-capture") fail("Микрофон не найден или занят другой программой.");
    else if (e.error === "network") {
      // На компьютере дописываем голос до конца и распознаём запись, на телефоне записи нет.
      if (!recorder) return fail("Распознавание речи не отвечает. Проверь интернет.");
      offline = true;
      markReady();
    }
  };
  // Браузер сам закрывает запись на тишине: пока время есть, открываем снова.
  sr.onend = () => {
    if (settled) return;
    ended = true;
    if (offline && !stopping) return;
    if (stopping || heard.length || restarts++ >= 4) return void finish();
    setTimeout(() => {
      if (settled) return;
      if (stopping) return void finish();
      try {
        begin();
      } catch {
        void finish();
      }
    }, 150);
  };

  function watch(source: MediaStream) {
    ctx = new AudioContext();
    void ctx.resume();
    const meter = ctx.createAnalyser();
    meter.fftSize = 1024;
    ctx.createMediaStreamSource(source).connect(meter);
    const data = new Float32Array(meter.fftSize);
    let floor = 0.01;
    let loud = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      meter.getFloatTimeDomainData(data);
      const rms = Math.sqrt(data.reduce((s, x) => s + x * x, 0) / data.length);
      onLevel(Math.min(1, rms * 7));
      if (!ready || stopping) return;
      const now = performance.now();
      if (rms > Math.max(0.012, floor * 3)) {
        // Щелчок мыши короче голоса: ждём несколько громких кадров.
        if (++loud >= 4) {
          first ||= now;
          last = now;
        }
      } else {
        loud = 0;
        floor = floor * 0.95 + rms * 0.05;
        if (last && now - last > (whole(heard[0]?.text ?? "") ? PAUSE : PATIENCE)) stop();
      }
    };
    raf = requestAnimationFrame(tick);
  }

  if (phone() || !navigator.mediaDevices) {
    // Safari на iPhone запускает распознавание только прямо из касания, без ожиданий перед ним.
    guard(15000);
    begin();
  } else {
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch (e) {
        const name = (e as Error).name;
        return fail(name === "NotAllowedError" ? "Нет доступа к микрофону. Разреши его в настройках браузера." : "Микрофон не найден или занят другой программой.");
      }
      if (settled || stopping) {
        stream.getTracks().forEach((x) => x.stop());
        return void finish();
      }
      try {
        recorder = new MediaRecorder(stream);
        recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      } catch {
        recorder = null;
      }
      watch(stream);
      guard(5000);
      try {
        begin();
      } catch {
        fail("Что-то пошло не так. Попробуй ещё раз.");
      }
    })();
  }

  return { take, stop };
}
