"use client";

import Link from "next/link";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import {
  assessWithAzure,
  azureAvailable,
  browserSpeechAvailable,
  demoAssessment,
  scoreTranscript,
  startBrowserRecognition,
  worstSounds,
  type Assessment,
  type BrowserSession,
  type Source,
} from "@/lib/assess";
import { encodeChallenge, type ChallengeData } from "@/lib/challenge";
import { moodFor, verdictFor } from "@/lib/cat";
import { SOUNDS, type Sound } from "@/lib/sounds";
import { getTwister, normalizeWord, TWISTERS, type Twister } from "@/lib/twisters";
import { Cat } from "./Cat";
import { Confetti } from "./Confetti";
import { LiveCat } from "./LiveCat";
import { MicWave } from "./MicWave";
import { MouthMirror } from "./MouthMirror";

type Phase = "intro" | "recording" | "analyzing" | "result";
const MAX_SECONDS = 30;

const SOURCE_LABEL: Record<Source, string> = {
  azure: "Оценка по звукам: Azure Pronunciation Assessment",
  browser: "Оценка по словам: распознавание речи в браузере",
  demo: "Демо-режим: браузер не распознаёт речь, результат примерный",
};

const store = {
  get(k: string) {
    try {
      return localStorage.getItem(k) ?? "";
    } catch {
      return "";
    }
  },
  set(k: string, v: string) {
    try {
      localStorage.setItem(k, v);
    } catch {}
  },
};

const tone = (x: number) => (x >= 80 ? "good" : x >= 60 ? "mid" : "bad");

export function ChallengeApp({ challenge }: { challenge: ChallengeData | null }) {
  const [phase, setPhase] = useState<Phase>("intro");
  const [twister, setTwister] = useState<Twister>(() => getTwister(challenge?.t));
  const [mode, setMode] = useState<Source | null>(null);
  const [live, setLive] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [result, setResult] = useState<Assessment | null>(null);
  const [error, setError] = useState<string | null>(null);
  const session = useRef<BrowserSession | null>(null);
  const micLevel = useRef(0);
  // Балл «приземлился», когда счётчик дошёл до конца: на этот момент завязаны конфетти и тряска окна.
  const [landed, setLanded] = useState(false);

  useEffect(() => {
    const forceDemo = new URLSearchParams(location.search).has("demo");
    (async () => {
      if (forceDemo) return setMode("demo");
      if (await azureAvailable()) return setMode("azure");
      setMode(browserSpeechAvailable() ? "browser" : "demo");
    })();
  }, []);

  // Таймер записи и автостоп на 30 секундах.
  useEffect(() => {
    if (phase !== "recording") return;
    const started = Date.now();
    const id = setInterval(() => {
      const s = Math.floor((Date.now() - started) / 1000);
      setSeconds(s);
      if (s >= MAX_SECONDS && mode === "browser") void finish();
    }, 250);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  async function start() {
    setError(null);
    setLive("");
    setResult(null);
    setSeconds(0);
    setLanded(false);
    setPhase("recording");
    try {
      if (mode === "azure") return show(await assessWithAzure(twister));
      if (mode === "browser") {
        session.current = startBrowserRecognition(setLive);
        return;
      }
      await new Promise((r) => setTimeout(r, 2600));
      show(demoAssessment(twister));
    } catch (e) {
      fail(e);
    }
  }

  async function finish() {
    const s = session.current;
    if (!s) return;
    session.current = null;
    setPhase("analyzing");
    try {
      const heard = await s.stop();
      await new Promise((r) => setTimeout(r, 600));
      show(scoreTranscript(twister, heard));
    } catch (e) {
      fail(e);
    }
  }

  function show(r: Assessment) {
    setResult(r);
    setPhase("result");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function fail(e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    setError(
      /permission|not-allowed|denied/i.test(msg)
        ? "Нет доступа к микрофону. Разреши его в настройках браузера и попробуй снова."
        : msg || "Что-то пошло не так. Попробуй ещё раз.",
    );
    setPhase("intro");
  }

  // Подсвечиваем уже сказанные слова: так видно, что тебя слышат.
  const said = useMemo(() => {
    const heard = live.split(/\s+/).map(normalizeWord).filter(Boolean);
    const set = new Set<number>();
    let j = 0;
    twister.words.forEach((w, i) => {
      const k = heard.indexOf(normalizeWord(w.text), j);
      if (k !== -1 && k - j < 3) {
        set.add(i);
        j = k + 1;
      }
    });
    return set;
  }, [live, twister]);

  const recording = phase === "recording" || phase === "analyzing";

  return (
    <main className={`page phase-${phase}`}>
      <header className="bar">
        <Link className="home" href="/" rel="home">
          <Cat size={30} />
          oki
        </Link>
        <span className="bar-note">Accent Challenge</span>
      </header>

      <section className="stage">
        <div className="stage-head">
          {phase === "result" && result ? (
            <ScoreHead result={result} challenge={challenge} onLanded={() => setLanded(true)} />
          ) : challenge ? (
            <h1 className="title">
              {challenge.n} набрал(а) {challenge.s}. Побьёшь?
            </h1>
          ) : (
            <h1 className="title">Какой у тебя акцент в английском?</h1>
          )}
        </div>

        <div className="window-wrap">
          <LiveCat className="peek-cat" level={phase === "recording" ? micLevel : undefined} />
          {phase === "intro" && (
            <>
              <span className="sticker s1">30 секунд</span>
              <span className="sticker s2">без регистрации</span>
            </>
          )}
          {landed && result && result.score >= 80 && <Confetti />}
          <div className={`window${landed && result && result.score < 60 ? " shake" : ""}`} aria-live="polite">
            <TwisterWords twister={twister} said={recording ? said : undefined} result={phase === "result" ? result : null} />
            <div className="window-foot">
              {phase === "intro" && !challenge && (
                <div className="picker" role="radiogroup" aria-label="Фраза">
                  {TWISTERS.map((t) => (
                    <button key={t.id} role="radio" aria-checked={t.id === twister.id} onClick={() => setTwister(t)}>
                      {t.label}
                    </button>
                  ))}
                </div>
              )}
              {phase === "intro" && challenge && <span>Фраза из вызова. У тебя 30 секунд</span>}
              {phase === "recording" && <MicWave level={micLevel} simulate={mode === "demo"} />}
              {recording && (
                <div className="timer" role="progressbar" aria-valuemin={0} aria-valuemax={MAX_SECONDS} aria-valuenow={seconds}>
                  <span
                    style={{
                      inlineSize: `${Math.min(100, (seconds / MAX_SECONDS) * 100)}%`,
                    }}
                  />
                  <em>{phase === "analyzing" ? "Слушаем каждый звук…" : `${seconds} с из ${MAX_SECONDS}`}</em>
                </div>
              )}
              {phase === "result" && result?.heard && result.source === "browser" && (
                <span>
                  Услышали: <i lang="en">{result.heard}</i>
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="stage-side">
          {phase === "intro" && (
            <>
              <p className="context">Прочитай фразу вслух. Через 30 секунд увидишь балл за каждое слово и звуки, которые выдают акцент.</p>
              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}
              <div className="action">
                <button className="ts-button" onClick={start} disabled={mode === null}>
                  {challenge ? "Принять вызов" : "Записать"}
                </button>
                <small>Нужен только микрофон</small>
              </div>
            </>
          )}
          {phase === "recording" && mode === "browser" && (
            <div className="action">
              <button className="ts-button" onClick={finish}>
                Готово
              </button>
              <small>Читай в обычном темпе</small>
            </div>
          )}
          {phase === "recording" && mode === "azure" && <p className="context">Запись остановится сама, когда ты замолчишь.</p>}
          {phase === "recording" && mode === "demo" && <p className="context">Демо-режим: результат появится через пару секунд.</p>}
        </div>
      </section>

      {phase === "result" && result && <After result={result} twister={twister} onRetry={() => setPhase("intro")} />}

      <footer className="foot">{mode ? SOURCE_LABEL[result?.source ?? mode] : " "}</footer>
    </main>
  );
}

/* ---------- Фраза в окне: одна и та же во всех состояниях ---------- */

function TwisterWords({ twister, said, result }: { twister: Twister; said?: Set<number>; result: Assessment | null }) {
  return (
    <p className="twister" lang="en">
      {twister.words.map((w, i) => {
        const r = result?.words[i];
        const cls = r ? `w ${tone(r.accuracy)}${r.error === "Omission" ? " omit" : ""}` : said?.has(i) ? "w said" : "w";
        return (
          <Fragment key={i}>
            <span
              className={cls}
              // Штамп по словам: интервалы сокращаются к концу фразы, поэтому группа читается волной, а не очередью.
              style={
                r
                  ? ({
                      "--d": `${Math.round(120 * Math.sqrt(i) * 1.6)}ms`,
                    } as React.CSSProperties)
                  : undefined
              }
            >
              {w.text}
              {r && <sup>{r.error === "Omission" ? "—" : r.accuracy}</sup>}
            </span>{" "}
          </Fragment>
        );
      })}
    </p>
  );
}

/* ---------- Шапка результата ---------- */

function useCountUp(target: number, ms = 1100) {
  const [v, setV] = useState(0);
  useEffect(() => {
    const instant = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = instant ? 1 : Math.min(1, (now - t0) / ms);
      setV(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

function ScoreHead({ result, challenge, onLanded }: { result: Assessment; challenge: ChallengeData | null; onLanded: () => void }) {
  const shown = useCountUp(result.score);
  const done = shown === result.score;
  useEffect(() => {
    if (done) onLanded();
  }, [done, onLanded]);
  const diff = challenge ? result.score - challenge.s : 0;
  return (
    <div className={done ? "score-head landed" : "score-head"}>
      {challenge && (
        <p className="versus">
          {diff > 0 ? "Победа." : diff < 0 ? `Минус ${-diff}.` : "Ничья."} Ты {result.score}, {challenge.n} {challenge.s}
        </p>
      )}
      <div className="score">
        <b>{shown}</b>
        <span>/100</span>
        <Cat mood={moodFor(result.score)} size={64} className="score-cat" />
      </div>
      <h1 className="verdict">{verdictFor(result.score)}</h1>
      <dl className="subs">
        <div>
          <dt>Точность</dt>
          <dd>{result.accuracy}</dd>
        </div>
        <div>
          <dt>Беглость</dt>
          <dd>{result.fluency}</dd>
        </div>
        <div>
          <dt>Полнота</dt>
          <dd>{result.completeness}</dd>
        </div>
      </dl>
    </div>
  );
}

/* ---------- После результата: звуки, зеркало, вызов ---------- */

function After({ result, twister, onRetry }: { result: Assessment; twister: Twister; onRetry: () => void }) {
  const weak = worstSounds(result);
  const [practice, setPractice] = useState<Sound | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(id);
  }, [toast]);

  return (
    <>
      {weak.length > 0 && (
        <section className="block sounds">
          <h2>Звуки, которые выдают акцент</h2>
          <ul>
            {weak.map((s) => {
              const sc = result.sounds.find((x) => x.key === s.key)!.score;
              const on = practice?.key === s.key;
              return (
                <li key={s.key}>
                  <button className={on ? "sound on" : "sound"} aria-expanded={on} onClick={() => setPractice(on ? null : s)}>
                    <span className="ipa">/{s.ipa}/</span>
                    <span className="sound-name">
                      {s.title}
                      <small>как в «{s.example}»</small>
                    </span>
                    <span className={`sound-score ${tone(sc)}`}>{sc}</span>
                    <span className="sound-go">{on ? "Свернуть" : "Тренировать"}</span>
                  </button>
                  {on && <MouthMirror sound={s} onClose={() => setPractice(null)} />}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <Share result={result} twister={twister} weakKey={weak[0]?.key} setToast={setToast} />

      <section className="block again">
        <button className="link" onClick={onRetry}>
          Попробовать ещё раз
        </button>
        <button
          className="link"
          onClick={() => setToast(`В приложении здесь откроется урок по /${(weak[0] ?? SOUNDS.th).ipa}/. Deep link в Oki пока замокан`)}
        >
          Урок в Oki
        </button>
      </section>

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </>
  );
}

function Share({
  result,
  twister,
  weakKey,
  setToast,
}: {
  result: Assessment;
  twister: Twister;
  weakKey?: Sound["key"];
  setToast: (s: string) => void;
}) {
  // Share рендерится только на клиенте (после записи), поэтому localStorage и location доступны сразу.
  const [name, setName] = useState(() => store.get("oki-name"));
  const code = encodeChallenge({
    n: name || "Друг",
    s: result.score,
    t: twister.id,
    w: weakKey,
  });
  // Превью карточки обновляем с паузой, а не на каждую букву имени.
  const [previewCode, setPreviewCode] = useState(code);
  useEffect(() => {
    const id = setTimeout(() => setPreviewCode(code), 450);
    return () => clearTimeout(id);
  }, [code]);
  const url = `${location.origin}/c/${code}`;
  const text = `Мой акцент в английском: ${result.score}/100. Побьёшь?`;

  async function challengeFriend() {
    store.set("oki-name", name);
    if (navigator.share) {
      try {
        await navigator.share({ title: "Oki Accent Challenge", text, url });
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
      }
    }
    await copy();
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      setToast("Ссылка скопирована. Отправь другу");
    } catch {
      setToast(url);
    }
  }

  return (
    <section className="block share">
      <h2>Брось вызов другу</h2>
      <p className="context">Друг откроет ссылку, прочитает ту же фразу и увидит, кто из вас звучит чище.</p>
      {/* eslint-disable-next-line @next/next/no-img-element -- динамическая PNG-карточка, оптимизация не нужна */}
      <img
        className="card"
        src={`/api/og?v=3&d=${previewCode}`}
        alt={`Карточка результата: ${result.score} из 100`}
        width={1200}
        height={630}
      />
      <label className="name">
        Имя на карточке
        <input
          value={name}
          maxLength={18}
          placeholder="Например, Айгерим"
          onChange={(e) => setName(e.target.value)}
          onBlur={() => store.set("oki-name", name)}
        />
      </label>
      <div className="action">
        <button className="ts-button" onClick={challengeFriend}>
          Бросить вызов
        </button>
      </div>
      <nav className="share-links" aria-label="Другие способы поделиться">
        <a href={`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">
          Telegram
        </a>
        <a href={`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`} target="_blank" rel="noreferrer">
          WhatsApp
        </a>
        <a href={`/api/og?v=3&d=${code}&f=story`} download="oki-accent.png">
          Картинка для Stories
        </a>
        <button className="link" onClick={copy}>
          Скопировать ссылку
        </button>
      </nav>
    </section>
  );
}
