"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  assessWithAzure,
  averageRound,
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
import type { ChallengeData } from "@/lib/challenge";
import { poseFor, verdictFor } from "@/lib/rank";
import type { Sound } from "@/lib/sounds";
import { LEVEL_TEXT, levelFor, nativeLikeness } from "@/lib/level";
import { getTwister, GROUPS, normalizeWord, ROUND, roundFrom, twistersIn, twisterText, type Twister } from "@/lib/twisters";
import { LINES, type LineId } from "@/lib/voice";
import { Confetti } from "./Confetti";
import { LangSwitch, useLang } from "./Lang";
import { MicWave } from "./MicWave";
import { Oki } from "./Oki";
import { ClipCard, SelfieCam, type Clip } from "./SelfieCam";
import { Leaderboard } from "./Leaderboard";
import { Share } from "./Share";
import { SoundTrainer } from "./SoundTrainer";
import { tone, TwisterWords } from "./TwisterWords";

// Пока человек решается, кот сам зазывает. После последней реплики больше не пристаёт.
// Реплики thirty («тридцать секунд») и stay («всего одна фраза») озвучены, но раунду из пяти фраз не подходят.
const INVITES: LineId[] = ["hello", "bet"];

// next — фраза оценена, на экране уже следующая.
type Phase = "intro" | "recording" | "analyzing" | "next" | "result";
const MAX_SECONDS = 30;

const SOURCE_LABEL: Record<Source, string> = {
  azure: "Оценка по звукам: Azure Pronunciation Assessment",
  browser: "Оценка по словам: распознавание речи в браузере. Шкала строгая: сам акцент браузер слышит не полностью, поэтому 100 не ставим",
  demo: "Демо-режим: браузер не распознаёт речь, результат примерный",
};

export function ChallengeApp({ challenge }: { challenge: ChallengeData | null }) {
  const { t } = useLang();
  const [phase, setPhase] = useState<Phase>("intro");
  const [first, setFirst] = useState<Twister>(() => getTwister(challenge?.t));
  const [takes, setTakes] = useState<Assessment[]>([]);
  const round = useMemo(() => roundFrom(first), [first]);
  const twister = round[Math.min(takes.length, ROUND - 1)];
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
  const [invite, setInvite] = useState(0);
  const [returned, setReturned] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const forceDemo = params.has("demo");
    const wanted = params.get("t");
    (async () => {
      // Задания из плана ведут сразу на нужную фразу: /?t=wv2.
      if (wanted && !challenge) setFirst(getTwister(wanted));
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

  useEffect(() => {
    if (phase !== "intro" || invite >= INVITES.length - 1) return;
    const id = setTimeout(() => {
      if (document.hidden) return;
      setReturned(false);
      setInvite(invite + 1);
    }, 9000);
    return () => clearTimeout(id);
  }, [phase, invite, returned]);

  useEffect(() => {
    let leftAt = 0;
    const onVisible = () => {
      if (document.hidden) leftAt = Date.now();
      else if (leftAt && Date.now() - leftAt > 5000) setReturned(true);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  async function start() {
    setError(null);
    setLive("");
    setResult(null);
    setSeconds(0);
    setLanded(false);
    setReturned(false);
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
    setTakes([]);
    setResult(null);
    setError(null);
    setPhase("intro");
  }

  function show(r: Assessment) {
    const all = [...takes, r];
    setTakes(all);
    if (all.length < ROUND) return setPhase("next");
    setResult(averageRound(all));
    setPhase("result");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function fail(e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    setError(
      /permission|not-allowed|denied/i.test(msg)
        ? t("Нет доступа к микрофону. Разреши его в настройках браузера и попробуй снова.")
        : msg || t("Что-то пошло не так. Попробуй ещё раз."),
    );
    // Уже прочитанные фразы не теряем: переписать нужно только эту.
    setPhase(takes.length ? "next" : "intro");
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

  const line: LineId | undefined =
    phase === "intro"
      ? error
        ? "deaf"
        : returned
          ? "back"
          : challenge && invite === 0
            ? "duel"
            : INVITES[invite]
      : phase === "result" && landed && result
        ? result.score >= 72
          ? "wow"
          : result.score >= 55
            ? "good"
            : "retry"
        : phase === "next" && error
          ? "deaf"
          : undefined;
  const words = twister.words.length;
  const speech = line
    ? t(LINES[line])
    : phase === "next"
      ? takes.length === ROUND - 1
        ? t("Последняя! Соберись")
        : t("Есть! Давай следующую")
    : phase === "recording"
      ? said.size === 0
        ? t("Ушки на макушке. Читай!")
        : said.size >= words
          ? t("Есть, каждое слово! Жми «Готово»")
          : said.size >= words / 2
            ? t("Ага, слышу! Ещё чуть-чуть")
            : t("Так-так, продолжай…")
      : t("Хм, дай подумать…");

  const recording = phase === "recording" || phase === "analyzing";

  return (
    <main className={`page phase-${phase}`}>
      <header className="bar">
        <Link className="home" href="/" rel="home">
          Oki
          <span>Accent Challenge</span>
        </Link>
        <LangSwitch />
        <a className="bar-cta" href="https://okilang.app" target="_blank" rel="noreferrer">
          {t("Приложение")}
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
                {t("Читай")} <em>{t("вслух")}</em>
              </h1>
              <p className="lead">{t("Кот слушает каждый звук")}</p>
            </>
          ) : phase === "next" ? (
            <>
              <h1 className="title">
                {t("Фраза")} <em>{t("{n} из {total}", { n: takes.length + 1, total: ROUND })}</em>
              </h1>
              <p className="lead">{t("За прошлую — {score} из 100", { score: takes[takes.length - 1].score })}</p>
            </>
          ) : phase === "analyzing" ? (
            <h1 className="title">
              {t("Считаем")} <em>{t("твой акцент")}</em>…
            </h1>
          ) : challenge ? (
            <>
              <p className="dare">
                <b>{t(challenge.n).slice(0, 1).toUpperCase()}</b>
                {t("{name} бросает тебе вызов", { name: t(challenge.n) })}
              </p>
              <h1 className="title">
                {t("Побьёшь")} <em>{t("{score} из 100?", { score: challenge.s })}</em>
              </h1>
              <p className="lead">{t("5 фраз, считаем средний балл")}</p>
            </>
          ) : (
            <>
              <h1 className="title">
                {t("Проверь свой")} <em>{t("английский акцент")}</em>
              </h1>
              <p className="lead">{t("5 фраз, средний балл и вызов другу")}</p>
            </>
          )}
        </div>
        <Oki
          text={speech}
          line={line}
          pose={error ? "shy" : landed && result ? poseFor(result.score) : "mic"}
          level={micLevel}
          listening={phase === "recording"}
          heard={said.size}
          silent={camera && !clip && phase !== "intro"}
        />
        <div className="hill" aria-hidden />
      </section>

      <section className={`card game${landed && result && result.score < 50 ? " shake" : ""}`} aria-live="polite">
        {landed && result && result.score >= 72 && <Confetti />}
        {phase === "intro" && !challenge && (
          <div className="tabs" role="radiogroup" aria-label={t("Тема фразы")}>
            {GROUPS.map((g) => (
              <button key={g.id} role="radio" aria-checked={g.id === first.group} onClick={() => setFirst(twistersIn(g.id)[0])}>
                {t(g.label)}
              </button>
            ))}
          </div>
        )}
        {phase === "result" && result ? (
          <Takes round={round} takes={takes} score={result.score} />
        ) : (
          <>
            <Steps takes={takes} />
            <TwisterWords twister={twister} said={recording ? said : undefined} result={null} />
          </>
        )}

        {phase === "intro" && (
          <div className="tools">
            <button className="tool" role="switch" aria-checked={camera} onClick={() => setCamera(!camera)}>
              🎥 {camera ? t("Снимаю") : t("Снять себя")}
            </button>
            {!challenge && (
              <Link className="tool" href="/train">
                👄 {t("Тренировать звуки")}
              </Link>
            )}
          </div>
        )}
        {/* Камера живёт до готового ролика: последние секунды на нём занимает плашка с баллом. */}
        {camera && !clip && (
          <SelfieCam
            phase={phase === "intro" ? "preview" : phase === "result" ? "stamp" : "rec"}
            caption={twisterText(twister)}
            stamp={result ? { big: String(result.score), small: `${levelFor(result.score)} · ${t(verdictFor(result.score))}`, pose: poseFor(result.score) } : null}
            onClip={setClip}
          />
        )}
        {phase === "recording" && <MicWave level={micLevel} simulate={mode === "demo"} />}
        {recording && (
          <div className="timer" role="progressbar" aria-valuemin={0} aria-valuemax={MAX_SECONDS} aria-valuenow={seconds}>
            <span style={{ inlineSize: `${Math.min(100, (seconds / MAX_SECONDS) * 100)}%` }} />
            <em>{phase === "analyzing" ? t("Слушаем каждый звук…") : t("{s} с из {max}", { s: seconds, max: MAX_SECONDS })}</em>
          </div>
        )}
        {error && (
          <p className="error" role="alert">
            {t(error)}
          </p>
        )}

        {phase === "intro" && (
          <button className="btn3d big" onClick={start} disabled={mode === null}>
            {challenge ? t("Принять вызов") : t("Записать")}
          </button>
        )}
        {phase === "next" && (
          <>
            <button className="btn3d big" onClick={start}>
              {t("Записать фразу {n}", { n: takes.length + 1 })}
            </button>
            <button className="btn3d ghost" onClick={retry}>
              {t("Начать заново")}
            </button>
          </>
        )}
        {phase === "intro" && !challenge && (
          <Link className="to-plan" href="/plan">
            {t("Узнать свой уровень: тест за минуту →")}
          </Link>
        )}
        {phase === "recording" && mode === "browser" && (
          <button className="btn3d big live" onClick={finish}>
            {t("Готово")}
          </button>
        )}
        {phase === "recording" && mode === "azure" && <p className="hint">{t("Запись остановится сама, когда ты замолчишь")}</p>}
        {phase === "recording" && mode === "demo" && <p className="hint">{t("Демо-режим: результат через пару секунд")}</p>}
      </section>

      {phase === "result" && result && clip && <ClipCard clip={clip} text={t("Мой английский звучит на {level}. Побьёшь?", { level: levelFor(result.score) })} />}
      {phase === "result" && result && <Share score={result.score} level={levelFor(result.score)} twisterId={first.id} weakKey={worstSounds(result)[0]?.key} />}
      {phase === "result" && result && <LevelCard result={result} />}
      {phase === "result" && result && <Sounds result={result} mode={mode ?? "demo"} />}
      {(phase === "result" || (phase === "intro" && !challenge)) && <Leaderboard score={phase === "result" ? result?.score : undefined} />}
      {phase === "result" && (
        <section className="block again">
          <button className="btn3d ghost" onClick={retry}>
            {t("Попробовать ещё раз")}
          </button>
        </section>
      )}

      <footer className="foot">{mode ? t(SOURCE_LABEL[result?.source ?? mode]) : " "}</footer>
    </main>
  );
}

/* ---------- Пять фраз раунда ---------- */

function Steps({ takes }: { takes: Assessment[] }) {
  const { t } = useLang();
  return (
    <ol className="steps" aria-label={t("Готово фраз: {n} из {total}", { n: takes.length, total: ROUND })}>
      {Array.from({ length: ROUND }, (_, i) => (
        <li key={i} className={takes[i] ? tone(takes[i].score) : i === takes.length ? "now" : ""}>
          {takes[i]?.score ?? i + 1}
        </li>
      ))}
    </ol>
  );
}

function Takes({ round, takes, score }: { round: Twister[]; takes: Assessment[]; score: number }) {
  const { t } = useLang();
  return (
    <div className="takes">
      <ol>
        {takes.map((a, i) => (
          <li key={round[i].id}>
            <b className={tone(a.score)}>{a.score}</b>
            <div>
              <TwisterWords twister={round[i]} result={a} />
              {a.heard && a.source === "browser" && (
                <p className="heard">
                  {t("Услышали:")} <i lang="en">{a.heard}</i>
                </p>
              )}
            </div>
          </li>
        ))}
      </ol>
      <p className="mean">
        {t("Среднее:")} ({takes.map((a) => a.score).join(" + ")}) ÷ {ROUND}{" "}
        <span>
          = <b>{score}</b>
        </span>
      </p>
    </div>
  );
}

/* ---------- Шапка результата ---------- */

// С какого балла загорается каждая звезда.
const STARS = [36, 55, 83];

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
  const { t } = useLang();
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
          {diff > 0 ? t("🏆 Победа!") : diff < 0 ? t("Минус {n}", { n: -diff }) : t("Ничья")} · {t("ты {me}, {name} {score}", { me: result.score, name: t(challenge.n), score: challenge.s })}
        </p>
      )}
      <div className="score">
        <b>{shown}</b>
        <span>{t("из 100")}</span>
      </div>
      {/* Звёзды загораются по очереди, когда счётчик доехал. */}
      <div className="stars" aria-label={t("{n} из 3 звёзд", { n: STARS.filter((x) => result.score >= x).length })}>
        {STARS.map((x, i) => (
          <span key={x} className={result.score >= x ? "on" : ""} style={{ "--d": `${i * 120}ms` } as React.CSSProperties}>
            ★
          </span>
        ))}
      </div>
      <h1 className="verdict">
        {levelFor(result.score)} · {t(verdictFor(result.score))}
      </h1>
      <dl className="subs">
        <div>
          <dt>{t("Точность")}</dt>
          <dd>{result.accuracy}</dd>
        </div>
        <div>
          <dt>{t("Беглость")}</dt>
          <dd>{result.fluency}</dd>
        </div>
        <div>
          <dt>{t("Полнота")}</dt>
          <dd>{result.completeness}</dd>
        </div>
      </dl>
    </div>
  );
}

/* ---------- Уровень произношения и мостик к тесту и плану ---------- */

function LevelCard({ result }: { result: Assessment }) {
  const { t } = useLang();
  const level = levelFor(result.score);
  return (
    <section className="block level">
      <div className="level-nums">
        <div>
          <b>{level}</b>
          <span>{t("уровень произношения")}</span>
        </div>
        <div>
          <b>{nativeLikeness(result)}%</b>
          <span>{t("похоже на носителя")}</span>
        </div>
      </div>
      <p className="context">
        {t("{text}. Это среднее по 5 фразам. Пройди тест уровня, и Оки составит план.", { text: t(LEVEL_TEXT[level].text) })}
      </p>
      <Link className="btn3d big" href="/plan">
        {t("Пройти тест и получить план")}
      </Link>
    </section>
  );
}

/* ---------- Слабые звуки и тренировка ---------- */

function Sounds({ result, mode }: { result: Assessment; mode: Source }) {
  const { t } = useLang();
  const weak = worstSounds(result);
  const [practice, setPractice] = useState<Sound | null>(null);
  if (!weak.length) return null;
  return (
    <section className="block sounds">
      <h2>{t("Звуки, которые выдают акцент")}</h2>
      <ul>
        {weak.map((s) => {
          const sc = result.sounds.find((x) => x.key === s.key)!.score;
          const on = practice?.key === s.key;
          return (
            <li key={s.key}>
              <button className={on ? "sound on" : "sound"} aria-expanded={on} onClick={() => setPractice(on ? null : s)}>
                <span className="ipa">/{s.ipa}/</span>
                <span className="sound-name">
                  {t(s.title)}
                  <small>{t("как в «{word}»", { word: s.example })}</small>
                </span>
                <span className={`sound-score ${tone(sc)}`}>{sc}</span>
                <span className="sound-go">{on ? t("Свернуть") : t("Тренировать")}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {practice && <SoundTrainer sound={practice} mode={mode} onClose={() => setPractice(null)} />}
    </section>
  );
}
