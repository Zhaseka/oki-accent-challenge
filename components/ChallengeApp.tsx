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
import { MouthMirror } from "./MouthMirror";

type Phase = "intro" | "recording" | "analyzing" | "result";
const MAX_SECONDS = 30;

const SOURCE_LABEL: Record<Source, string> = {
  azure: "Оценка: Azure Pronunciation Assessment, по фонемам",
  browser: "Оценка: распознавание речи в браузере, по словам",
  demo: "Демо-режим: браузер не умеет распознавать речь, результат примерный",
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

export function ChallengeApp({ challenge }: { challenge: ChallengeData | null }) {
  const [phase, setPhase] = useState<Phase>("intro");
  const [twister, setTwister] = useState<Twister>(() => getTwister(challenge?.t));
  const [mode, setMode] = useState<Source | null>(null);
  const [live, setLive] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [result, setResult] = useState<Assessment | null>(null);
  const [error, setError] = useState<string | null>(null);
  const session = useRef<BrowserSession | null>(null);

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
    setPhase("recording");
    try {
      if (mode === "azure") {
        const r = await assessWithAzure(twister);
        return show(r);
      }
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

  return (
    <main className="shell">
      <header className="topbar">
        <Link className="brand" href="/">
          <Cat size={34} />
          <span>oki</span>
          <span className="brand-tag">Accent Challenge</span>
        </Link>
      </header>

      {phase === "intro" && (
        <Intro
          challenge={challenge}
          twister={twister}
          setTwister={setTwister}
          onStart={start}
          ready={mode !== null}
          error={error}
        />
      )}
      {(phase === "recording" || phase === "analyzing") && (
        <Recording
          twister={twister}
          live={live}
          seconds={seconds}
          phase={phase}
          mode={mode}
          onStop={finish}
        />
      )}
      {phase === "result" && result && (
        <Result result={result} twister={twister} challenge={challenge} onRetry={() => setPhase("intro")} />
      )}

      <footer className="foot">
        Демо growth-фичи для Oki.{mode && ` ${SOURCE_LABEL[result?.source ?? mode]}.`}
      </footer>
    </main>
  );
}

/* ---------------- Экран 1: скороговорка ---------------- */

function TwisterText({ twister, said }: { twister: Twister; said?: Set<number> }) {
  return (
    <p className="twister" lang="en">
      {twister.words.map((w, i) => (
        <span key={i} className={said?.has(i) ? "w said" : "w"}>
          {w.text}{" "}
        </span>
      ))}
    </p>
  );
}

function Intro({
  challenge,
  twister,
  setTwister,
  onStart,
  ready,
  error,
}: {
  challenge: ChallengeData | null;
  twister: Twister;
  setTwister: (t: Twister) => void;
  onStart: () => void;
  ready: boolean;
  error: string | null;
}) {
  return (
    <section className="intro">
      {challenge ? (
        <div className="duel-banner">
          <Cat mood="wow" size={64} />
          <div>
            <div className="eyebrow">Тебе бросили вызов</div>
            <h1>
              {challenge.n} набрал(а) <b>{challenge.s}/100</b>. Побьёшь?
            </h1>
          </div>
        </div>
      ) : (
        <div className="hero">
          <Cat size={92} />
          <h1>Какой у тебя акцент в английском?</h1>
          <p className="lead">Прочитай скороговорку вслух. За 30 секунд узнаешь балл и звуки, на которых ошибаешься, и вызовешь друга.</p>
        </div>
      )}

      <div className="card twister-card">
        <div className="card-top">
          <span className="eyebrow">Читай вслух</span>
          {!challenge && (
            <div className="chips" role="tablist" aria-label="Скороговорка">
              {TWISTERS.map((t) => (
                <button
                  key={t.id}
                  role="tab"
                  aria-selected={t.id === twister.id}
                  className={t.id === twister.id ? "chip on" : "chip"}
                  onClick={() => setTwister(t)}
                >
                  {t.label}
                </button>
              ))}
            </div>
          )}
        </div>
        <TwisterText twister={twister} />
      </div>

      {error && <p className="error" role="alert">{error}</p>}

      <button className="cta" onClick={onStart} disabled={!ready}>
        <span className="rec-dot" /> {challenge ? "Принять вызов" : "Записать"}
      </button>
      <p className="fine center">Без регистрации · нужен только микрофон</p>
    </section>
  );
}

/* ---------------- Экран 2: запись ---------------- */

function Recording({
  twister,
  live,
  seconds,
  phase,
  mode,
  onStop,
}: {
  twister: Twister;
  live: string;
  seconds: number;
  phase: Phase;
  mode: Source | null;
  onStop: () => void;
}) {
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

  const analyzing = phase === "analyzing";
  return (
    <section className="recording">
      <div className={analyzing ? "pulse thinking" : "pulse"}>
        <Cat mood={analyzing ? "wow" : "happy"} size={84} />
      </div>
      <div className="eyebrow center">{analyzing ? "Слушаем каждый звук…" : `Говори · ${seconds}s / ${MAX_SECONDS}s`}</div>
      <div className="card twister-card">
        <TwisterText twister={twister} said={said} />
      </div>
      {mode === "browser" && !analyzing && (
        <button className="cta stop" onClick={onStop}>
          <span className="stop-sq" /> Готово
        </button>
      )}
      {mode === "azure" && !analyzing && <p className="fine center">Запись остановится сама, когда ты замолчишь</p>}
    </section>
  );
}

/* ---------------- Экран 3: результат ---------------- */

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

const tone = (x: number) => (x >= 80 ? "good" : x >= 60 ? "mid" : "bad");

function Result({
  result,
  twister,
  challenge,
  onRetry,
}: {
  result: Assessment;
  twister: Twister;
  challenge: ChallengeData | null;
  onRetry: () => void;
}) {
  const shown = useCountUp(result.score);
  const weak = worstSounds(result);
  const [practice, setPractice] = useState<Sound | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(id);
  }, [toast]);

  const diff = challenge ? result.score - challenge.s : 0;
  const R = 54;
  const C = 2 * Math.PI * R;

  return (
    <section className="result">
      {challenge && (
        <div className={`versus ${diff > 0 ? "win" : diff < 0 ? "lose" : ""}`}>
          <div>
            <span>Ты</span>
            <b>{result.score}</b>
          </div>
          <div className="vs">vs</div>
          <div>
            <span>{challenge.n}</span>
            <b>{challenge.s}</b>
          </div>
          <p>{diff > 0 ? "Победа! Отправь ответный вызов 👇" : diff < 0 ? `Минус ${-diff}. Ещё попытка?` : "Ничья!"}</p>
        </div>
      )}

      <div className="score-card card">
        <div className="ring">
          <svg viewBox="0 0 120 120" width="150" height="150" aria-hidden>
            <circle cx="60" cy="60" r={R} fill="none" stroke="var(--line)" strokeWidth="10" />
            <circle
              cx="60"
              cy="60"
              r={R}
              fill="none"
              stroke={`var(--${tone(result.score)})`}
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={C}
              strokeDashoffset={C * (1 - shown / 100)}
              transform="rotate(-90 60 60)"
            />
          </svg>
          <div className="ring-num">
            <b>{shown}</b>
            <span>/100</span>
          </div>
        </div>
        <div className="score-side">
          <Cat mood={moodFor(result.score)} size={64} />
          <h2>{verdictFor(result.score)}</h2>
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
      </div>

      <div className="card">
        <div className="eyebrow">Слово за словом</div>
        <p className="twister words-scored" lang="en">
          {result.words.map((w, i) => (
            <Fragment key={i}>
              <span className={`w ${tone(w.accuracy)} ${w.error === "Omission" ? "omit" : ""}`} title={`${w.accuracy}/100`}>
                {w.text}
                <sub>{w.error === "Omission" ? "пропуск" : w.accuracy}</sub>
              </span>{" "}
            </Fragment>
          ))}
        </p>
        {result.heard && result.source === "browser" && (
          <p className="fine">
            Услышали: <i lang="en">«{result.heard}»</i>
          </p>
        )}
      </div>

      {weak.length > 0 && (
        <div className="card">
          <div className="eyebrow">Твои слабые звуки</div>
          <div className="sounds">
            {weak.map((s) => {
              const sc = result.sounds.find((x) => x.key === s.key)!.score;
              return (
                <button key={s.key} className={`sound ${practice?.key === s.key ? "on" : ""}`} onClick={() => setPractice(s)}>
                  <span className="ipa big">/{s.ipa}/</span>
                  <span className={`badge ${tone(sc)}`}>{sc}</span>
                  <span className="sound-title">{s.title}</span>
                  <span className="sound-cta">Тренировать с камерой →</span>
                </button>
              );
            })}
          </div>
          {practice && <MouthMirror sound={practice} onClose={() => setPractice(null)} />}
        </div>
      )}

      <Share result={result} twister={twister} weakKey={weak[0]?.key} setToast={setToast} />

      <div className="row">
        <button className="ghost" onClick={onRetry}>
          ↻ Ещё раз
        </button>
        <button
          className="ghost"
          onClick={() => setToast(`В приложении здесь откроется урок по /${(weak[0] ?? SOUNDS.th).ipa}/ (deep link в Oki замокан)`)}
        >
          Урок в Oki →
        </button>
      </div>

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </section>
  );
}

/* ---------------- Вызов другу ---------------- */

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

  const code = encodeChallenge({ n: name || "Друг", s: result.score, t: twister.id, w: weakKey });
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
      setToast("Ссылка скопирована. Кидай другу!");
    } catch {
      setToast(url);
    }
  }

  return (
    <div className="card share">
      <div className="eyebrow">Брось вызов другу</div>
      {/* eslint-disable-next-line @next/next/no-img-element -- динамическая PNG-карточка, оптимизация не нужна */}
      <img className="og-preview" src={`/api/og?d=${previewCode}`} alt={`Карточка результата: ${result.score}/100`} width={1200} height={630} />
      <label className="name-field">
        <span>Имя на карточке</span>
        <input value={name} maxLength={18} placeholder="Например, Айгерим" onChange={(e) => setName(e.target.value)} onBlur={() => store.set("oki-name", name)} />
      </label>
      <button className="cta" onClick={challengeFriend}>
        Бросить вызов
      </button>
      <div className="share-row">
        <a className="pill" href={`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">
          Telegram
        </a>
        <a className="pill" href={`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`} target="_blank" rel="noreferrer">
          WhatsApp
        </a>
        <a className="pill" href={`/api/og?d=${code}&f=story`} download="oki-accent.png">
          Для Stories
        </a>
        <button className="pill" onClick={copy}>
          Копировать
        </button>
      </div>
    </div>
  );
}
