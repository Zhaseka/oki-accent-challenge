"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from "react";
import {
  assessWithAzure,
  azureAvailable,
  browserSpeechAvailable,
  demoAssessment,
  scoreTranscript,
  startBrowserRecognition,
  type Assessment,
  type BrowserSession,
  type Source,
} from "@/lib/assess";
import { combine, LEVEL_TEXT, LEVELS, type Level, type TestResult } from "@/lib/level";
import { buildPlan, dateRu, MINUTES, PRICES, PURPOSES, targetsFor, type Purpose } from "@/lib/plan";
import { poseFor, type Pose } from "@/lib/rank";
import { SOUNDS } from "@/lib/sounds";
import { readJson, store } from "@/lib/store";
import { LINES } from "@/lib/voice";
import { normalizeWord, TEST, twisterText } from "@/lib/twisters";
import { MicWave } from "./MicWave";
import { Oki } from "./Oki";
import { ClipCard, SelfieCam, type Clip } from "./SelfieCam";
import { Share } from "./Share";
import { TwisterWords } from "./TwisterWords";

const STEPS = ["hello", "test", "level", "why", "target", "time", "build", "plan", "signup", "pay", "done"] as const;
type Step = (typeof STEPS)[number];
// next — фраза оценена, ждём следующую. stamp — камера дописывает плашку с уровнем в конец ролика.
type Rec = "idle" | "rec" | "think" | "next" | "stamp";

const MAX_SECONDS = 20;
const SAVED = "oki-plan-v2";
type Saved = { result: TestResult; purpose: Purpose; target: Level; minutes: number; at: number };

export function PlanFlow() {
  const [step, setStep] = useState<Step>("hello");
  const [mode, setMode] = useState<Source | null>(null);
  const [saved, setSaved] = useState<Saved | null>(null);

  const [items, setItems] = useState<{ id: string; a: Assessment }[]>([]);
  const [rec, setRec] = useState<Rec>("idle");
  const [live, setLive] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [camera, setCamera] = useState(false);
  const [clip, setClip] = useState<Clip | null>(null);
  const [result, setResult] = useState<TestResult | null>(null);

  const [purpose, setPurpose] = useState<Purpose | null>(null);
  const [target, setTarget] = useState<Level | null>(null);
  const [minutes, setMinutes] = useState<number | null>(null);
  const [startedAt, setStartedAt] = useState(0);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");

  const session = useRef<BrowserSession | null>(null);
  const micLevel = useRef(0);
  const fallback = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Пока показываем разбор, на экране остаётся только что прочитанная фраза.
  const shown = rec === "next" || rec === "stamp" ? items.length - 1 : items.length;
  const phrase = TEST[Math.min(shown, TEST.length - 1)];

  useEffect(() => {
    (async () => {
      setSaved(readJson<Saved>(SAVED));
      setName(store.get("oki-name"));
      if (new URLSearchParams(location.search).has("demo")) return setMode("demo");
      if (await azureAvailable()) return setMode("azure");
      setMode(browserSpeechAvailable() ? "browser" : "demo");
    })();
    return () => void session.current?.stop().catch(() => {});
  }, []);

  useEffect(() => {
    if (rec !== "rec") return;
    const started = Date.now();
    const id = setInterval(() => {
      const s = Math.floor((Date.now() - started) / 1000);
      setSeconds(s);
      if (s >= MAX_SECONDS && mode === "browser") void finish();
    }, 250);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rec]);

  const said = useMemo(() => {
    const heard = new Set(live.split(/\s+/).map(normalizeWord));
    return new Set(phrase.words.flatMap((w, i) => (heard.has(normalizeWord(w.text)) ? [i] : [])));
  }, [live, phrase]);

  const plan = useMemo(
    () => (result && purpose && target && minutes && startedAt ? buildPlan(result, purpose, target, minutes, new Date(startedAt)) : null),
    [result, purpose, target, minutes, startedAt],
  );
  // Другу отправляем фразу, которая получилась лучше всего.
  const best = result && [...result.phrases].sort((a, b) => b.score - a.score)[0];

  function go(next: Step) {
    setStep(next);
    window.scrollTo({ top: 0 });
  }

  function restart() {
    setItems([]);
    setClip(null);
    setResult(null);
    setError(null);
    setRec("idle");
    go("test");
  }

  async function start() {
    setError(null);
    setLive("");
    setSeconds(0);
    setRec("rec");
    const now = TEST[items.length];
    try {
      if (mode === "browser") session.current = startBrowserRecognition(setLive);
      else if (mode === "azure") done(now.id, await assessWithAzure(now));
      else {
        await new Promise((r) => setTimeout(r, 2200));
        done(now.id, demoAssessment(now));
      }
    } catch (e) {
      fail(e);
    }
  }

  async function finish() {
    const s = session.current;
    if (!s) return;
    session.current = null;
    setRec("think");
    try {
      const heard = await s.stop();
      done(phrase.id, scoreTranscript(phrase, heard));
    } catch (e) {
      fail(e);
    }
  }

  function fail(e: unknown) {
    setError(e instanceof Error ? e.message : "Что-то пошло не так. Попробуй ещё раз.");
    setRec("idle");
  }

  function done(id: string, a: Assessment) {
    const all = [...items, { id, a }];
    setItems(all);
    if (all.length < TEST.length) return setRec("next");
    setResult(combine(all));
    if (camera) {
      setRec("stamp");
      // Если камера не ответила, результат всё равно показываем.
      fallback.current = setTimeout(reveal, 3400);
    } else reveal();
  }

  function reveal() {
    clearTimeout(fallback.current);
    setRec("idle");
    go("level");
  }

  function build() {
    setStartedAt(Date.now());
    go("build");
    setTimeout(() => go("plan"), 2200);
  }

  function signup() {
    store.set("oki-name", name.trim());
    if (result && purpose && target && minutes)
      store.set(SAVED, JSON.stringify({ result, purpose, target, minutes, at: startedAt } satisfies Saved));
    go("pay");
  }

  function openSaved(s: Saved) {
    setResult(s.result);
    setPurpose(s.purpose);
    setTarget(s.target);
    setMinutes(s.minutes);
    setStartedAt(s.at);
    go("plan");
  }

  const index = STEPS.indexOf(step);
  const back: Partial<Record<Step, Step>> = { test: "hello", why: "level", target: "why", time: "target", signup: "plan", pay: "signup" };

  return (
    <main className={`page flow step-${step}`}>
      <div className="sky" aria-hidden>
        <i className="cloud c1" />
        <i className="cloud c2" />
      </div>
      <header className="flow-bar">
        {back[step] && rec === "idle" ? (
          <button className="flow-back" onClick={() => go(back[step]!)} aria-label="Назад">
            ←
          </button>
        ) : (
          <Link className="flow-back" href="/" aria-label="К челленджу">
            ✕
          </Link>
        )}
        <div className="flow-progress" role="progressbar" aria-valuemin={0} aria-valuemax={STEPS.length - 1} aria-valuenow={index} aria-label="Прогресс">
          <span style={{ inlineSize: `${(index / (STEPS.length - 1)) * 100}%` }} />
        </div>
      </header>

      <div className="flow-body" key={step}>
        {step === "hello" && (
          <>
            <Say pose="mic" big line="test">
              {LINES.test}
            </Say>
            <Card>
              <h1>Узнай свой уровень и получи план</h1>
              <ol className="promise">
                <li>Три фразы вслух, около минуты</li>
                <li>Уровень произношения от A1 до C1</li>
                <li>План на каждый день под твою цель</li>
              </ol>
              <button className="btn3d big" onClick={restart} disabled={mode === null}>
                Начать
              </button>
              {saved && (
                <button className="btn3d ghost" onClick={() => openSaved(saved)}>
                  Открыть мой план
                </button>
              )}
            </Card>
          </>
        )}

        {step === "test" && (
          <>
            <Say pose={rec === "next" || rec === "stamp" ? poseFor(items[items.length - 1].a.score) : "mic"} level={micLevel} listening={rec === "rec"} heard={said.size} line={error && rec === "idle" ? "deaf" : undefined} silent={camera}>
              {rec === "rec"
                ? said.size === 0 ? "Ушки на макушке. Читай!" : said.size >= phrase.words.length ? "Есть, каждое слово! Жми «Готово»" : "Так-так, слушаю…"
                : rec === "think"
                  ? "Считаю…"
                  : rec === "stamp" && result
                    ? `Твой уровень — ${result.level}!`
                    : rec === "next"
                      ? `${items[items.length - 1].a.score} из 100. ${items.length === 1 ? "Дальше чуть сложнее" : "Последняя, самая хитрая"}`
                      : error ? LINES.deaf : "Читай вслух в обычном темпе"}
            </Say>
            <Card>
              <p className="kicker">
                Фраза {shown + 1} из {TEST.length}
              </p>
              <div className={rec === "rec" || rec === "think" ? "phase-recording" : rec === "next" || rec === "stamp" ? "phase-result" : undefined}>
                <TwisterWords
                  key={phrase.id + rec}
                  twister={phrase}
                  said={rec === "rec" || rec === "think" ? said : undefined}
                  result={rec === "next" || rec === "stamp" ? items[items.length - 1].a : null}
                />
              </div>
              {/* Одно видео на весь тест: камера пишет от первой фразы до плашки с уровнем. */}
              {camera && (
                <SelfieCam
                  phase={rec === "stamp" ? "stamp" : rec === "idle" && items.length === 0 ? "preview" : "rec"}
                  caption={twisterText(phrase)}
                  stamp={result ? { big: result.level, small: `Похоже на носителя на ${result.native}%`, pose: poseFor(result.score) } : null}
                  onClip={(c) => {
                    setClip(c);
                    reveal();
                  }}
                />
              )}
              {rec === "rec" && (
                <>
                  <MicWave level={micLevel} simulate={mode === "demo"} />
                  <div className="timer" role="progressbar" aria-valuemin={0} aria-valuemax={MAX_SECONDS} aria-valuenow={seconds}>
                    <span style={{ inlineSize: `${Math.min(100, (seconds / MAX_SECONDS) * 100)}%` }} />
                    <em>{seconds} с</em>
                  </div>
                </>
              )}
              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}
              {rec === "idle" && items.length === 0 && (
                <div className="tools">
                  <button className="tool" role="switch" aria-checked={camera} onClick={() => setCamera(!camera)}>
                    🎥 {camera ? "Снимаю" : "Снять себя"}
                  </button>
                </div>
              )}
              {rec === "idle" || rec === "next" ? (
                <button className="btn3d big" onClick={start}>
                  {rec === "next" ? "Следующая фраза" : "Прочитать вслух"}
                </button>
              ) : (
                <button className="btn3d big" onClick={finish} disabled={rec !== "rec" || mode !== "browser"}>
                  {rec !== "rec" ? "Считаю…" : mode === "browser" ? "Готово" : "Слушаю…"}
                </button>
              )}
              {mode === "demo" && <Fine>Демо-режим: браузер не распознаёт речь, баллы будут примером.</Fine>}
            </Card>
          </>
        )}

        {step === "level" && result && best && (
          <>
            <Say pose={poseFor(result.score)}>
              {result.score >= 72 ? "Ого, вот это звук!" : result.score >= 55 ? "Хорошая база! Знаю, что подтянуть" : "Не страшно, отсюда расти быстрее всего"}
            </Say>
            <Card>
              {result.demo && <p className="kicker">Пример оценки, не твой голос</p>}
              <div className="band">
                <b>{result.level}</b>
                <span>
                  {LEVEL_TEXT[result.level].name}
                  <small>{LEVEL_TEXT[result.level].text}</small>
                </span>
              </div>
              <ol className="ladder" aria-label="Шкала уровней">
                {LEVELS.map((l) => (
                  <li key={l} className={LEVELS.indexOf(l) <= LEVELS.indexOf(result.level) ? "on" : ""} aria-current={l === result.level || undefined}>
                    {l}
                  </li>
                ))}
              </ol>
              <div className="native">
                <div style={{ "--p": `${result.native}%` } as React.CSSProperties}>
                  <i />
                </div>
                <p>
                  На <b>{result.native}%</b> похоже на носителя
                </p>
              </div>
              {result.weak.length > 0 && (
                <>
                  <h2>Звуки, которые тебя выдают</h2>
                  <ul className="weak">
                    {result.weak.map((k) => (
                      <li key={k}>
                        <span className="ipa">/{SOUNDS[k].ipa}/</span>
                        <p>
                          <b>{SOUNDS[k].title}</b>
                          {SOUNDS[k].tip}
                        </p>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <button className="btn3d big" onClick={() => go("why")}>
                Составить план
              </button>
              <button className="btn3d ghost" onClick={restart}>
                Пройти ещё раз
              </button>
              <Fine>Это уровень произношения по трём фразам. Шкала строгая, 100 не ставим. Грамматику и словарь тест не проверяет.</Fine>
            </Card>
            {clip && <ClipCard clip={clip} text={`Мой английский звучит на ${result.level}. А твой?`} />}
            <Share score={best.score} level={result.level} twisterId={best.id} weakKey={result.weak[0]} />
          </>
        )}

        {step === "why" && (
          <Pick say="Зачем тебе английский?" pose="mic">
            {PURPOSES.map((p) => (
              <Option key={p.id} icon={p.icon} on={purpose === p.id} onClick={() => (setPurpose(p.id), go("target"))}>
                {p.label}
              </Option>
            ))}
          </Pick>
        )}

        {step === "target" && result && (
          <Pick say={`Сейчас ты звучишь на ${result.level}. Какая цель?`} pose="mic">
            {targetsFor(result.level).map((t) => (
              <Option key={t} badge={t} on={target === t} onClick={() => (setTarget(t), go("time"))}>
                {t === result.level ? "Держать уровень" : LEVEL_TEXT[t].text}
              </Option>
            ))}
          </Pick>
        )}

        {step === "time" && (
          <Pick say="Сколько минут в день готов(а) заниматься?" pose="mic">
            {MINUTES.map((x) => (
              <Option key={x.m} icon={x.icon} note={x.label} on={minutes === x.m} onClick={() => (setMinutes(x.m), build())}>
                {x.m} минут в день
              </Option>
            ))}
          </Pick>
        )}

        {step === "build" && result && (
          <>
            <Say pose="mic" big>
              Собираю план под тебя…
            </Say>
            <Card>
              <ul className="building">
                <li>{result.weak.length ? `Слабые звуки: ${result.weak.map((k) => `/${SOUNDS[k].ipa}/`).join(", ")}` : "Слабых звуков нет, шлифуем речь"}</li>
                <li>Цель: {target}</li>
                <li>{minutes} минут в день</li>
              </ul>
            </Card>
          </>
        )}

        {step === "plan" && plan && result && (
          <>
            <Say pose="joy" line="plan">{name ? `${name}, план готов!` : "Твой план готов!"}</Say>
            <Card>
              <div className="path">
                <div>
                  <small>Сейчас</small>
                  <b>{result.level}</b>
                </div>
                <div className="next">
                  <small>{plan.next === result.level ? "Держим" : dateRu(plan.nextDate)}</small>
                  <b>{plan.next}</b>
                </div>
                {plan.target !== plan.next && (
                  <div>
                    <small>{dateRu(plan.targetDate)}</small>
                    <b>{plan.target}</b>
                  </div>
                )}
              </div>
              <h2>Каждый день, {minutes} минут</h2>
              <ul className="day">
                {plan.day.map((d) => (
                  <li key={d.title}>
                    <i aria-hidden>{d.icon}</i>
                    <div>
                      <b>{d.title}</b>
                      <span>{d.text}</span>
                    </div>
                    {d.href ? <Link href={d.href}>Начать</Link> : <em>{d.minutes} мин</em>}
                  </li>
                ))}
              </ul>
              <h2>Первый месяц</h2>
              <ol className="weeks">
                {plan.weeks.map((w) => (
                  <li key={w.title}>
                    <b>{w.title}</b>
                    <span>{w.text}</span>
                  </li>
                ))}
              </ol>
              <button className="btn3d big" onClick={() => go("signup")}>
                Сохранить план
              </button>
              <Fine>Даты считаем так: около 30 часов практики на уровень. Это ориентир, у всех по-разному.</Fine>
            </Card>
          </>
        )}

        {step === "signup" && (
          <>
            <Say pose="mic">Как тебя зовут? Подпишу твой план</Say>
            <Card>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  signup();
                }}
              >
                <h1>Создай профиль</h1>
                <label className="name">
                  Имя
                  <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={18} autoComplete="given-name" placeholder="Например, Айгерим" />
                </label>
                <label className="name">
                  Почта
                  <input value={email} onChange={(e) => setEmail(e.target.value)} required type="email" autoComplete="email" placeholder="you@example.com" />
                </label>
                <button className="btn3d big">Зарегистрироваться</button>
                <Fine>Это демо: аккаунт не создаётся, почта никуда не отправляется, план хранится только в этом браузере.</Fine>
              </form>
            </Card>
          </>
        )}

        {step === "pay" && plan && <Pay name={name} next={plan.next} keep={plan.next === result?.level} date={dateRu(plan.nextDate)} minutes={minutes!} onDone={() => go("done")} />}

        {step === "done" && plan && (
          <>
            <Say pose="joy" big>
              Готово! Начнём прямо сейчас?
            </Say>
            <Card>
              <h1>День 1</h1>
              <p className="hint-line">Первое задание уже открыто: звук /{SOUNDS[plan.sounds[0]].ipa}/, {plan.day[0].minutes} мин.</p>
              <Link className="btn3d big" href={plan.day[0].href!}>
                Начать первый урок
              </Link>
              <a className="btn3d ghost" href="https://okilang.app" target="_blank" rel="noreferrer">
                Скачать приложение Oki
              </a>
            </Card>
          </>
        )}

     </div>
    </main>
  );
}

/* ---------- Подписка: цены Oki, оплата в демо не подключена ---------- */

function Pay({ name, next, keep, date, minutes, onDone }: { name: string; next: Level; keep: boolean; date: string; minutes: number; onDone: () => void }) {
  const [plan, setPlan] = useState<"yearly" | "monthly">("yearly");
  const [tapped, setTapped] = useState(false);
  return (
    <>
      <Say pose="joy">
        {keep ? `${name}, держим ${next}! Хватит ${minutes} минут в день` : `${name}, твой следующий уровень — ${next}. ${minutes} минут в день, ориентир ${date}`}
      </Say>
      <Card>
        <h1>Oki Premium</h1>
        <ul className="promise check">
          <li>Разговоры с Оки без лимита</li>
          <li>Весь план и новый замер уровня каждый месяц</li>
          <li>Разбор всех слабых звуков с камерой</li>
        </ul>
        <div className="prices" role="radiogroup" aria-label="Тариф">
          {(["yearly", "monthly"] as const).map((id) => (
            <button key={id} role="radio" aria-checked={plan === id} onClick={() => setPlan(id)}>
              <span>
                <b>{PRICES[id].label}</b>
                <small>{PRICES[id].total}</small>
              </span>
              <strong>
                {PRICES[id].perMonth}
                <small> / мес</small>
              </strong>
              {id === "yearly" && <em>Выгодно</em>}
            </button>
          ))}
        </div>
        {tapped ? (
          <div className="notice" role="status">
            <b>Здесь откроется оплата</b>
            <p>В демо она не подключена: деньги не списываются, данные карты мы не спрашиваем.</p>
            <button className="btn3d big" onClick={onDone}>
              Продолжить
            </button>
          </div>
        ) : (
          <>
            <button className="btn3d big" onClick={() => setTapped(true)}>
              Оформить за {plan === "yearly" ? "$88 в год" : "$10 в месяц"}
            </button>
            <button className="btn3d ghost" onClick={onDone}>
              Пока бесплатно
            </button>
          </>
        )}
        <Fine>Подписка продлевается автоматически, отменить можно в любой момент. Цены с сайта okilang.app.</Fine>
      </Card>
    </>
  );
}

/* ---------- Кирпичики ---------- */

function Say({ big, children, ...oki }: { big?: boolean; children: string } & Omit<ComponentProps<typeof Oki>, "text">) {
  return (
    <div className={big ? "say big" : "say"}>
      <Oki text={children} {...oki} />
    </div>
  );
}

const Card = ({ children }: { children: ReactNode }) => <section className="card flow-card">{children}</section>;
const Fine = ({ children }: { children: ReactNode }) => <p className="fine">{children}</p>;

function Pick({ say, pose, children }: { say: string; pose: Pose; children: ReactNode }) {
  return (
    <>
      <Say pose={pose}>{say}</Say>
      <div className="options">{children}</div>
    </>
  );
}

function Option({ icon, badge, note, on, onClick, children }: { icon?: string; badge?: string; note?: string; on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button className="option" aria-pressed={on} onClick={onClick}>
      {icon && <i aria-hidden>{icon}</i>}
      {badge && <strong>{badge}</strong>}
      <b>{children}</b>
      {note && <small>{note}</small>}
    </button>
  );
}
