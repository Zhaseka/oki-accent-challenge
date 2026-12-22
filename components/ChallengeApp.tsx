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
import { poseFor, verdictFor } from "@/lib/rank";
import { SOUNDS, type Sound } from "@/lib/sounds";
import { nativeLikeness, pronunciationBand } from "@/lib/ielts";
import { LAST, store } from "@/lib/store";
import { getTwister, GROUPS, nextTwister, normalizeWord, twistersIn, twisterText, type Twister } from "@/lib/twisters";
import { Confetti } from "./Confetti";
import { HeroCat } from "./HeroCat";
import { MicWave } from "./MicWave";
import { MouthMirror } from "./MouthMirror";
import { ClipCard, SelfieCam, type Clip } from "./SelfieCam";

type Phase = "intro" | "recording" | "analyzing" | "result";
const MAX_SECONDS = 30;

const SOURCE_LABEL: Record<Source, string> = {
  azure: "Оценка по звукам: Azure Pronunciation Assessment",
  browser: "Оценка по словам: распознавание речи в браузере",
  demo: "Демо-режим: браузер не распознаёт речь, результат примерный",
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
  const [camera, setCamera] = useState(false);
  const [clip, setClip] = useState<Clip | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const forceDemo = params.has("demo");
    const wanted = params.get("t");
    (async () => {
      // Задания из плана ведут сразу на нужную фразу: /?t=wv2.
      if (wanted && !challenge) setTwister(getTwister(wanted));
      if (forceDemo) return setMode("demo");
      if (await azureAvailable()) return setMode("azure");
      setMode(browserSpeechAvailable() ? "browser" : "demo");
    })();
  }, [challenge]);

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
    setClip(null);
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

  function retry() {
    setClip(null);
    setPhase("intro");
  }

  function show(r: Assessment) {
    setResult(r);
    setPhase("result");
    if (r.source !== "demo") store.set(LAST, JSON.stringify({ score: r.score, weak: worstSounds(r).map((x) => x.key) }));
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
          Oki
          <span>Accent Challenge</span>
        </Link>
        <a className="bar-cta" href="https://okilang.app" target="_blank" rel="noreferrer">
          Приложение
        </a>
      </header>

      <section className="hero">
        <div className="sky" aria-hidden>
          <i className="cloud c1" />
          <i className="cloud c2" />
          <i className="cloud c3" />
        </div>
        <div className="hero-text">
          {phase === "result" && result ? (
            <ScoreHead result={result} challenge={challenge} onLanded={() => setLanded(true)} />
          ) : phase === "recording" ? (
            <>
              <h1 className="title">
                Читай <em>вслух</em>
              </h1>
              <p className="lead">Кот слушает каждый звук</p>
            </>
          ) : phase === "analyzing" ? (
            <h1 className="title">
              Считаем <em>твой акцент</em>…
            </h1>
          ) : challenge ? (
            <>
              <p className="dare">
                <b>{challenge.n.slice(0, 1).toUpperCase()}</b>
                {challenge.n} бросает тебе вызов
              </p>
              <h1 className="title">
                Побьёшь <em>{challenge.s} из 100?</em>
              </h1>
            </>
          ) : (
            <>
              <h1 className="title">
                Проверь свой <em>английский акцент</em>
              </h1>
              <p className="lead">Балл, слабые звуки и вызов другу</p>
            </>
          )}
        </div>
        <HeroCat pose={landed && result ? poseFor(result.score) : "mic"} level={phase === "recording" ? micLevel : undefined} />
        <div className="hill" aria-hidden />
      </section>

      <section className={`card game${landed && result && result.score < 60 ? " shake" : ""}`} aria-live="polite">
        {landed && result && result.score >= 80 && <Confetti />}
        {phase === "intro" && !challenge && (
          <div className="tabs" role="radiogroup" aria-label="Тема фразы">
            {GROUPS.map((g) => (
              <button key={g.id} role="radio" aria-checked={g.id === twister.group} onClick={() => setTwister(twistersIn(g.id)[0])}>
                {g.label}
              </button>
            ))}
          </div>
        )}
        <TwisterWords twister={twister} said={recording ? said : undefined} result={phase === "result" ? result : null} />

        {phase === "intro" && (
          <div className="tools">
            {!challenge && (
              <button className="tool" onClick={() => setTwister(nextTwister(twister))}>
                🔀 Другая фраза
              </button>
            )}
            <button className="tool" role="switch" aria-checked={camera} onClick={() => setCamera(!camera)}>
              🎥 {camera ? "Снимаю" : "Снять себя"}
            </button>
          </div>
        )}
        {/* Камера живёт до готового ролика: последние секунды на нём занимает плашка с баллом. */}
        {camera && !clip && (
          <SelfieCam
            phase={phase === "intro" ? "preview" : phase === "result" ? "stamp" : "rec"}
            caption={twisterText(twister)}
            stamp={result ? { big: String(result.score), small: verdictFor(result.score), pose: poseFor(result.score) } : null}
            onClip={setClip}
          />
        )}
        {phase === "recording" && <MicWave level={micLevel} simulate={mode === "demo"} />}
        {recording && (
          <div className="timer" role="progressbar" aria-valuemin={0} aria-valuemax={MAX_SECONDS} aria-valuenow={seconds}>
            <span style={{ inlineSize: `${Math.min(100, (seconds / MAX_SECONDS) * 100)}%` }} />
            <em>{phase === "analyzing" ? "Слушаем каждый звук…" : `${seconds} с из ${MAX_SECONDS}`}</em>
          </div>
        )}
        {phase === "result" && result?.heard && result.source === "browser" && (
          <p className="heard">
            Услышали: <i lang="en">{result.heard}</i>
          </p>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        {phase === "intro" && (
          <button className="btn3d big" onClick={start} disabled={mode === null}>
            {challenge ? "Принять вызов" : "Записать"}
          </button>
        )}
        {phase === "intro" && !challenge && (
          <Link className="to-plan" href="/plan">
            Узнать свой балл IELTS Speaking →
          </Link>
        )}
        {phase === "recording" && mode === "browser" && (
          <button className="btn3d big live" onClick={finish}>
            Готово
          </button>
        )}
        {phase === "recording" && mode === "azure" && <p className="hint">Запись остановится сама, когда ты замолчишь</p>}
        {phase === "recording" && mode === "demo" && <p className="hint">Демо-режим: результат через пару секунд</p>}
      </section>

      {phase === "result" && result && clip && <ClipCard clip={clip} text={`Мой акцент в английском: ${result.score}/100. Побьёшь?`} />}
      {phase === "result" && result && <Ielts result={result} />}
      {phase === "result" && result && <After result={result} twister={twister} onRetry={retry} />}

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
          {diff > 0 ? "🏆 Победа!" : diff < 0 ? `Минус ${-diff}` : "Ничья"} · ты {result.score}, {challenge.n} {challenge.s}
        </p>
      )}
      <div className="score">
        <b>{shown}</b>
        <span>из 100</span>
      </div>
      {/* Звёзды загораются по очереди, когда счётчик доехал: 50, 70 и 90 баллов. */}
      <div className="stars" aria-label={`${[50, 70, 90].filter((t) => result.score >= t).length} из 3 звёзд`}>
        {[50, 70, 90].map((t, i) => (
          <span key={t} className={result.score >= t ? "on" : ""} style={{ "--d": `${i * 120}ms` } as React.CSSProperties}>
            ★
          </span>
        ))}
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

/* ---------- Тот же результат в шкале IELTS и мостик к плану ---------- */

function Ielts({ result }: { result: Assessment }) {
  const band = pronunciationBand(result.score);
  const native = nativeLikeness(result.accuracy, result.fluency);
  return (
    <section className="block ielts">
      <div className="ielts-nums">
        <div>
          <b>{band.toFixed(1)}</b>
          <span>IELTS, произношение</span>
        </div>
        <div>
          <b>{native}%</b>
          <span>похоже на носителя</span>
        </div>
      </div>
      <p className="context">
        Это ориентир по одной фразе. Ответь на настоящий вопрос из Part 1, и Оки оценит всю речь и составит план{band < 7 ? " до 7.0" : ""}.
      </p>
      <Link className="btn3d big" href="/plan">
        Получить свой план
      </Link>
    </section>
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
                </li>
              );
            })}
          </ul>
          {practice && <MouthMirror sound={practice} onClose={() => setPractice(null)} />}
        </section>
      )}

      <Share result={result} twister={twister} weakKey={weak[0]?.key} setToast={setToast} />

      <section className="block again">
        <button className="btn3d ghost" onClick={onRetry}>
          Попробовать ещё раз
        </button>
        <button
          className="btn3d ghost"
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
        className="share-card"
        src={`/api/og?v=5&d=${previewCode}`}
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
        <button className="btn3d big" onClick={challengeFriend}>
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
        <a href={`/api/og?v=5&d=${code}&f=story`} download="oki-accent.png">
          Картинка для Stories
        </a>
        <button className="link" onClick={copy}>
          Скопировать ссылку
        </button>
      </nav>
    </section>
  );
}
