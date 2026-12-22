"use client";

import { useEffect, useRef, useState } from "react";
import { assessWithAzure, type Source } from "@/lib/assess";
import { listen } from "@/lib/listen";
import { compare, judgeAzure, judgeHeard, mouthAt, total, WORDS, type Attempt, type Heard, type Word } from "@/lib/practice";
import type { Sound } from "@/lib/sounds";
import { hush } from "@/lib/voice";
import { useLang } from "./Lang";
import { bestFrame, MouthCam, type MouthSample } from "./MouthCam";
import { MouthDiagram } from "./MouthDiagram";
import { tone } from "./TwisterWords";

// start — микрофон ещё включается, говорить рано: начало слова пропало бы.
type Phase = "idle" | "fast" | "slow" | "start" | "listen" | "think";

/** Тренировка звука: послушай образец, повтори в микрофон и на камеру, получи разбор и сравнение с прошлой попыткой. */
export function SoundTrainer({ sound, mode, onClose }: { sound: Sound; mode: Source; onClose?: () => void }) {
  const { t } = useLang();
  const [pick, setPick] = useState({ key: sound.key, i: 0 });
  const words = WORDS[sound.key];
  const index = pick.key === sound.key ? pick.i : 0;
  const word = words[index];
  const id = `${sound.key}:${word.text}`;
  const [log, setLog] = useState<Record<string, Attempt[]>>({});
  const tries = log[id] ?? [];
  const last = tries.at(-1);

  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState<number | null>(null);
  // Ошибка относится к своему слову: при переходе к другому звуку она не нужна.
  const [failed, setFailed] = useState<{ id: string; text: string } | null>(null);
  const error = failed?.id === id ? failed.text : null;
  const setError = (text: string | null) => setFailed(text ? { id, text } : null);
  const player = useRef<(() => void) | null>(null);
  const listener = useRef<{ stop: () => void } | null>(null);
  const sample = useRef<MouthSample>({ on: false, frames: [] });
  const alive = useRef(true);
  const level = useRef<HTMLElement>(null);
  const [live, setLive] = useState("");
  // Последняя запись голоса: послушать себя после образца.
  const [mine, setMine] = useState<{ id: string; url: string } | null>(null);
  useEffect(() => () => void (mine && URL.revokeObjectURL(mine.url)), [mine]);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      player.current?.();
      listener.current?.stop();
    };
  }, []);

  function silence() {
    player.current?.();
    player.current = null;
    setProgress(null);
  }

  // Рот на схеме идёт вслед за голосом, поэтому на медленной версии он тоже медленный.
  function play(slow: boolean) {
    hush();
    silence();
    setError(null);
    setPhase(slow ? "slow" : "fast");
    player.current = sayWord(word.text, slow, setProgress, (ok) => {
      player.current = null;
      setPhase("idle");
      setProgress(null);
      if (!ok) setError("Не удалось включить образец: в браузере нет английского голоса.");
    });
  }

  async function record() {
    hush();
    silence();
    setError(null);
    setLive("");
    setMine(null);
    setPhase(mode === "browser" ? "start" : "listen");
    sample.current = { on: true, frames: [] };
    let span: [number, number] | undefined;
    try {
      let judged: Pick<Attempt, "voice" | "heard" | "slip" | "clean">;
      if (mode === "azure") judged = judgeAzure(sound.key, await assessWithAzure({ id, group: sound.key, words: [{ text: "Say", sounds: [] }, { text: word.text, sounds: [sound.key] }, { text: "again", sounds: [] }] }));
      else {
        let heard: Heard;
        if (mode === "browser") {
          const l = listen({
            onReady: () => alive.current && setPhase("listen"),
            onThink: () => alive.current && setPhase("think"),
            onText: (x) => alive.current && setLive(x),
            onLevel: (x) => level.current?.style.setProperty("--level", String(x)),
          });
          listener.current = l;
          const take = await l.take;
          if (!alive.current) return;
          heard = take.heard;
          span = take.span;
          if (take.clip) setMine({ id, url: URL.createObjectURL(take.clip) });
          if (!heard.length && take.spoke) throw new Error("Голос слышно, а слово не разобрать. Скажи фразу целиком и чуть медленнее.");
          if (take.spoke === false) throw new Error("Микрофон молчит. Проверь, тот ли микрофон выбран в браузере, и говори ближе к нему.");
        } else {
          await new Promise((r) => setTimeout(r, 1600));
          heard = demoHeard(word, tries.length);
        }
        if (!heard.length) throw new Error("Не расслышали ни слова. Говори громче и ближе к микрофону.");
        judged = judgeHeard(word, heard);
      }
      if (!alive.current) return;
      const best = bestFrame(sample.current, span);
      const mouth = best ? Math.round(best.total * 100) : null;
      const now: Attempt = { ...judged, word: word.text, mouth, rules: best?.rules ?? [], score: total(judged.voice, mouth), demo: mode === "demo" };
      setLog((l) => ({ ...l, [id]: [...(l[id] ?? []), now] }));
    } catch (e) {
      if (alive.current) setError(e instanceof Error ? e.message : "Что-то пошло не так. Попробуй ещё раз.");
    } finally {
      sample.current.on = false;
      listener.current = null;
      if (alive.current) setPhase("idle");
    }
  }

  const busy = phase === "start" || phase === "listen" || phase === "think";
  function stopNow() {
    setPhase("think");
    listener.current?.stop();
  }

  const [a, b] = word.at;

  return (
    <div className="mirror trainer">
      <div className="mirror-head">
        <h3>
          {t("Тренируем")} <span className="ipa">/{sound.ipa}/</span>
        </h3>
        {onClose && (
          <button className="icon-btn" onClick={onClose} aria-label={t("Закрыть тренировку")}>
            ✕
          </button>
        )}
      </div>

      <div className="tabs" role="radiogroup" aria-label={t("Слово")}>
        {words.map((w, i) => (
          <button
            key={w.text}
            role="radio"
            lang="en"
            aria-checked={i === index}
            disabled={busy}
            onClick={() => {
              silence();
              setPhase("idle");
              setError(null);
              setPick({ key: sound.key, i });
            }}
          >
            {w.text}
          </button>
        ))}
      </div>

      <p className="sample" lang="en">
        <b>
          {word.text.slice(0, a)}
          <mark>{word.text.slice(a, b)}</mark>
          {word.text.slice(b)}
        </b>
        <span className="ipa">/{word.ipa}/</span>
      </p>

      <div className="tools">
        <button className="tool" aria-pressed={phase === "fast"} onClick={() => play(false)} disabled={busy}>
          🔊 {t("Обычно")}
        </button>
        <button className="tool" aria-pressed={phase === "slow"} onClick={() => play(true)} disabled={busy}>
          🐢 {t("Медленно")}
        </button>
      </div>

      <div className="mirror-grid">
        <figure className="mirror-pane target">
          <MouthDiagram shape={progress === null ? sound.shape : mouthAt(word, progress)} size={170} />
          <figcaption>{progress === null ? t("Рот на звуке /{ipa}/", { ipa: sound.ipa }) : t("Смотри, как движется рот")}</figcaption>
        </figure>
        <MouthCam sound={sound} sample={sample} />
      </div>

      <p className="tip">{t(sound.tip)}</p>
      {sound.self && <p className="self-check">{t("Камера этого не видит, проверь себя: {what}", { what: t(sound.self) })}</p>}

      <p className="say-it">
        {t("Скажи целиком:")}{" "}
        <b lang="en">
          Say <mark>{word.text}</mark> again
        </b>
        <small>{t("Отдельное короткое слово браузер не замечает, а внутри фразы слышит.")}</small>
      </p>
      <button
        className={phase === "listen" ? "btn3d big live" : "btn3d big"}
        onClick={busy ? stopNow : record}
        disabled={phase === "start" || phase === "think" || (busy && mode !== "browser")}
      >
        {phase === "start"
          ? t("Включаю микрофон…")
          : phase === "listen"
            ? t("Говори! Слушаю и смотрю…")
            : phase === "think"
              ? t("Разбираю…")
              : last
                ? t("Сказать ещё раз")
                : t("Записать себя")}
      </button>
      {busy && mode === "browser" && (
        <div className="hearing" aria-live="polite">
          <i ref={level} aria-hidden />
          <span>{live ? <>{t("Слышу:")} <b lang="en">{live}</b></> : phase === "start" ? t("Секунду, ещё не говори") : t("Полоска движется, когда тебя слышно")}</span>
        </div>
      )}
      {error && (
        <p className="error" role="alert">
          {t(error)}
        </p>
      )}

      {mine?.id === id && !busy && (
        <div className="compare">
          <button className="tool" onClick={() => play(false)}>
            🔊 {t("Образец")}
          </button>
          <button
            className="tool"
            onClick={() => {
              silence();
              setPhase("idle");
              const audio = new Audio(mine.url);
              player.current = () => audio.pause();
              void audio.play().catch(() => {});
            }}
          >
            🎧 {t("Моя запись")}
          </button>
        </div>
      )}
      {last && !busy && <Feedback key={tries.length + id} sound={sound} tries={tries} onNext={index < words.length - 1 ? () => setPick({ key: sound.key, i: index + 1 }) : undefined} />}
      <p className="fine">{t("Голос проверяет распознавание речи, форму рта — камера по мимике. Это подсказка, а не диагноз. Видео никуда не отправляется.")}</p>
    </div>
  );
}

const spokenMs = new Map<string, number>();

// Образец читает американский голос, встроенный в браузер и телефон. Возвращает функцию остановки.
function sayWord(text: string, slow: boolean, onProgress: (p: number) => void, onEnd: (ok: boolean) => void): () => void {
  const synth = window.speechSynthesis;
  if (!synth) {
    onEnd(false);
    return () => {};
  }
  const u = new SpeechSynthesisUtterance(text);
  const voices = synth.getVoices().filter((v) => v.lang.replace("_", "-") === "en-US");
  u.lang = "en-US";
  u.voice = voices.find((v) => /google|samantha|natural|enhanced|premium/i.test(v.name)) ?? voices[0] ?? null;
  // Голоса macOS почти не слушаются скорости: 0.4 замедляет слово всего на треть, поэтому там берём минимум.
  const mac = /Macintosh/.test(navigator.userAgent);
  u.rate = slow ? (mac ? 0.1 : 0.4) : 1;
  // Синтез не сообщает длительность заранее: сначала прикидываем по длине слова, потом помним настоящую.
  const id = `${text}:${slow}`;
  const ms = spokenMs.get(id) ?? (290 + 60 * text.length) * (slow ? (mac ? 1.6 : 2.2) : 1);
  let t0 = 0;
  let raf = 0;
  let over = false;
  let started = false;
  const finish = (ok: boolean) => {
    if (over) return;
    over = true;
    cancelAnimationFrame(raf);
    clearTimeout(guard);
    onEnd(ok);
  };
  // Голоса нет или он завис: не оставляем кнопку нажатой навсегда.
  let guard = setTimeout(() => finish(false), 3000);
  u.onstart = () => {
    started = true;
    clearTimeout(guard);
    guard = setTimeout(() => finish(true), 6000);
    t0 = performance.now();
    const tick = (now: number) => {
      onProgress(Math.min(1, (now - t0) / ms));
      if (!over) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  };
  u.onend = () => {
    if (started && !over) spokenMs.set(id, performance.now() - t0);
    finish(started);
  };
  u.onerror = () => finish(false);
  synth.cancel();
  synth.speak(u);
  return () => {
    over = true;
    cancelAnimationFrame(raf);
    clearTimeout(guard);
    synth.cancel();
  };
}

// Без распознавания речи показываем пример: сначала промах, потом чище.
function demoHeard(word: Word, n: number): Heard {
  const slip = Object.keys(word.slips)[0];
  if (n === 0 && slip) return [{ text: slip, confidence: 0.8 }, { text: word.text, confidence: 0.5 }];
  if (n === 1 && slip) return [{ text: word.text, confidence: 0.7 }, { text: slip, confidence: 0.6 }];
  return [{ text: word.text, confidence: 0.9 }];
}

function Feedback({ sound, tries, onNext }: { sound: Sound; tries: Attempt[]; onNext?: () => void }) {
  const { t } = useLang();
  const now = tries[tries.length - 1];
  const before = tries.at(-2);
  const diff = before ? now.score - before.score : 0;
  const all = compare(sound.key, now, before);
  const good = all.filter((x) => x.ok);
  const bad = all.filter((x) => !x.ok);
  const list = (items: typeof all) => (
    <ul>
      {items.map((x) => (
        <li key={x.label}>
          {t(x.label, x.vars)}
          {x.was === false && x.ok && <em className="up">{t("стало лучше")}</em>}
          {x.was === true && !x.ok && <em className="down">{t("в прошлый раз вышло")}</em>}
        </li>
      ))}
    </ul>
  );
  return (
    <section className="feedback" aria-live="polite">
      <header>
        <strong className={tone(now.score)}>{now.score}</strong>
        <p>
          <b>
            {!before
              ? now.clean ? t("Хорошее начало") : t("Есть что поправить")
              : diff > 0 ? t("Лучше на {n}", { n: diff }) : diff < 0 ? t("Минус {n}, бывает", { n: -diff }) : t("Как в прошлый раз")}
          </b>
          <small>
            {t("голос {n}", { n: now.voice })}
            {now.mouth !== null ? ` · ${t("рот {n}", { n: now.mouth })}` : ` · ${t("рот не видно")}`}
          </small>
        </p>
        {tries.length > 1 && (
          <ol aria-label={t("Все попытки")}>
            {tries.slice(-6).map((x, i) => (
              <li key={i} className={tone(x.score)} style={{ blockSize: `${Math.max(14, x.score)}%` }}>
                <span>{x.score}</span>
              </li>
            ))}
          </ol>
        )}
      </header>
      {now.demo && <p className="demo-tag">{t("Пример оценки, не твой голос")}</p>}
      {good.length > 0 && (
        <div className="fb good">
          <h4>{t("Получилось")}</h4>
          {list(good)}
        </div>
      )}
      {bad.length > 0 && (
        <div className="fb bad">
          <h4>{t("Ещё поработай")}</h4>
          {list(bad)}
        </div>
      )}
      {bad.length === 0 && onNext && (
        <button className="btn3d ghost" onClick={onNext}>
          {t("Чисто! Следующее слово")}
        </button>
      )}
    </section>
  );
}
