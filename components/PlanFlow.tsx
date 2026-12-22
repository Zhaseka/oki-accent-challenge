"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { browserSpeechAvailable, startBrowserRecognition, type BrowserSession } from "@/lib/assess";
import {
  assessAnswer,
  CRITERIA,
  DEMO_ANSWER,
  MAX_ANSWER_SECONDS,
  MIN_SECONDS,
  QUESTIONS,
  type CriterionKey,
  type SpeakingResult,
} from "@/lib/ielts";
import { buildPlan, dateRu, MINUTES, PRICES, PURPOSES, TARGETS, type Purpose } from "@/lib/plan";
import type { Pose } from "@/lib/rank";
import { SOUNDS, type SoundKey } from "@/lib/sounds";
import { LAST, readJson, store, type LastChallenge } from "@/lib/store";
import { HeroCat } from "./HeroCat";
import { MicWave } from "./MicWave";
import { ClipCard, SelfieCam, type Clip } from "./SelfieCam";

const STEPS = ["hello", "ask", "score", "why", "target", "time", "build", "plan", "signup", "pay", "done"] as const;
type Step = (typeof STEPS)[number];
// stamp — ответ уже оценён, камера дописывает плашку с баллом в конец ролика.
type Rec = "idle" | "rec" | "think" | "stamp";

const SAVED = "oki-plan";
type Saved = { result: SpeakingResult; weak: SoundKey[]; purpose: Purpose; target: number; minutes: number; at: number; name: string };

const bandPose = (b: number): Pose => (b >= 7 ? "joy" : b >= 5 ? "mic" : "shy");

export function PlanFlow() {
  const [step, setStep] = useState<Step>("hello");
  const [demo, setDemo] = useState<boolean | null>(null);
  const [last, setLast] = useState<LastChallenge | null>(null);
  const [saved, setSaved] = useState<Saved | null>(null);

  const [qi, setQi] = useState(0);
  const [rec, setRec] = useState<Rec>("idle");
  const [live, setLive] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [camera, setCamera] = useState(false);
  const [clip, setClip] = useState<Clip | null>(null);
  const [result, setResult] = useState<SpeakingResult | null>(null);

  const [purpose, setPurpose] = useState<Purpose | null>(null);
  const [target, setTarget] = useState<number | null>(null);
  const [minutes, setMinutes] = useState<number | null>(null);
  const [startedAt, setStartedAt] = useState(0);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");

  const session = useRef<BrowserSession | null>(null);
  const micLevel = useRef(0);
  // Когда появлялись новые слова: по этим отметкам считаются длина ответа и паузы.
  const marks = useRef<number[]>([]);
  const heard = useRef("");
  const fallback = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    (async () => {
      setDemo(new URLSearchParams(location.search).has("demo") || !browserSpeechAvailable());
      setLast(readJson<LastChallenge>(LAST));
      setSaved(readJson<Saved>(SAVED));
      setName(store.get("oki-name"));
      setQi(Math.floor(Math.random() * QUESTIONS.length));
    })();
    return () => void session.current?.stop().catch(() => {});
  }, []);

  useEffect(() => {
    if (rec !== "rec") return;
    const started = Date.now();
    const id = setInterval(() => {
      const s = Math.floor((Date.now() - started) / 1000);
      setSeconds(s);
      if (demo) setLive(DEMO_ANSWER.split(" ").slice(0, s * 6).join(" "));
      if (s >= (demo ? 9 : MAX_ANSWER_SECONDS)) void finish();
    }, 250);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rec]);

  const plan = useMemo(
    () => (result && purpose && target && minutes && startedAt ? buildPlan(result, last?.weak ?? [], purpose, target, minutes, new Date(startedAt)) : null),
    [result, last, purpose, target, minutes, startedAt],
  );

  function go(next: Step) {
    setStep(next);
    window.scrollTo({ top: 0 });
  }

  function start() {
    setError(null);
    setLive("");
    setSeconds(0);
    setResult(null);
    setClip(null);
    marks.current = [];
    heard.current = "";
    try {
      if (!demo)
        session.current = startBrowserRecognition((text) => {
          if (text.trim() !== heard.current.trim()) marks.current.push(performance.now());
          heard.current = text;
          setLive(text);
        });
      setRec("rec");
    } catch {
      setError("Этот браузер не умеет распознавать речь. Открой страницу в Chrome или Safari.");
    }
  }

  async function finish() {
    if (rec !== "rec") return;
    setRec("think");
    try {
      let r: SpeakingResult;
      if (demo) {
        await new Promise((x) => setTimeout(x, 900));
        r = assessAnswer({ transcript: DEMO_ANSWER, confidence: 0.86, seconds: 28, longestPause: 1.8 }, null, true);
      } else {
        const h = await session.current!.stop();
        session.current = null;
        const m = marks.current;
        const gaps = m.slice(1).map((t, i) => (t - m[i]) / 1000);
        // Слово звучит чуть раньше, чем появляется на экране, поэтому к длине ответа добавляем полсекунды.
        const spoken = m.length ? (m[m.length - 1] - m[0]) / 1000 + 0.5 : 0;
        r = assessAnswer({ transcript: h.transcript, confidence: h.confidence, seconds: spoken, longestPause: Math.max(0, ...gaps) }, last?.score ?? null);
      }
      setResult(r);
      if (camera) {
        setRec("stamp");
        // Если камера не ответила, результат всё равно показываем.
        fallback.current = setTimeout(reveal, 3400);
      } else reveal();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Что-то пошло не так. Попробуй ещё раз.");
      setRec("idle");
    }
  }

  function reveal() {
    clearTimeout(fallback.current);
    setRec("idle");
    go("score");
  }

  function build() {
    setStartedAt(Date.now());
    go("build");
    setTimeout(() => go("plan"), 2200);
  }

  function signup() {
    store.set("oki-name", name.trim());
    if (result && purpose && target && minutes)
      store.set(SAVED, JSON.stringify({ result, weak: last?.weak ?? [], purpose, target, minutes, at: startedAt, name: name.trim() } satisfies Saved));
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

  const q = QUESTIONS[qi];
  const index = STEPS.indexOf(step);
  const back: Partial<Record<Step, Step>> = { ask: "hello", why: "score", target: "why", time: "target", signup: "plan", pay: "signup" };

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
            <Say pose="mic" big>
              Привет, я Оки! Ответь мне на один вопрос, как на IELTS, и я скажу, на сколько ты говоришь
            </Say>
            <Card>
              <h1>Узнай свой балл Speaking и получи план</h1>
              <ol className="promise">
                <li>Вопрос из Part 1, от {MIN_SECONDS} секунд</li>
                <li>Балл по четырём критериям IELTS</li>
                <li>План на каждый день под твою цель</li>
              </ol>
              <button className="btn3d big" onClick={() => go("ask")} disabled={demo === null}>
                Начать
              </button>
              {saved && (
                <button className="btn3d ghost" onClick={() => openSaved(saved)}>
                  Открыть мой план
                </button>
              )}
              <Fine>Оценка ориентировочная, это не официальный балл IELTS.</Fine>
            </Card>
          </>
        )}

        {step === "ask" && (
          <>
            <Say pose="mic" level={rec === "rec" ? micLevel : undefined}>
              {rec === "rec" ? "Слушаю тебя!" : rec === "think" ? "Считаю баллы…" : rec === "stamp" ? "Вот твой балл!" : "Отвечай как другу: полными фразами и с примером"}
            </Say>
            <Card>
              <p className="kicker">Speaking Part 1 · {q.topic}</p>
              <h1 lang="en">{q.q}</h1>
              {rec === "idle" && <p className="hint-line">{q.hint}</p>}
              {camera && (
                <SelfieCam
                  phase={rec === "idle" ? "preview" : rec === "stamp" ? "stamp" : "rec"}
                  caption={q.q}
                  stamp={result ? { big: result.band.toFixed(1), small: "примерный балл IELTS Speaking", pose: bandPose(result.band) } : null}
                  onClip={(c) => {
                    setClip(c);
                    reveal();
                  }}
                />
              )}
              {rec !== "idle" && (
                <>
                  <MicWave level={micLevel} simulate={!!demo} />
                  <p className="live" lang="en" aria-live="polite">
                    {live || "…"}
                  </p>
                  <div className="timer" role="progressbar" aria-valuemin={0} aria-valuemax={MAX_ANSWER_SECONDS} aria-valuenow={seconds}>
                    <span style={{ inlineSize: `${Math.min(100, (seconds / MAX_ANSWER_SECONDS) * 100)}%` }} />
                    <em>
                      {seconds} с {seconds < MIN_SECONDS && !demo ? `· ещё ${MIN_SECONDS - seconds} с для точной оценки` : "· можно заканчивать"}
                    </em>
                  </div>
                </>
              )}
              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}
              {rec === "idle" ? (
                <>
                  <div className="tools">
                    <button className="tool" onClick={() => setQi((qi + 1) % QUESTIONS.length)}>
                      🔀 Другой вопрос
                    </button>
                    <button className="tool" role="switch" aria-checked={camera} onClick={() => setCamera(!camera)}>
                      🎥 {camera ? "Снимаю" : "Снять себя"}
                    </button>
                  </div>
                  <button className="btn3d big" onClick={start}>
                    Ответить голосом
                  </button>
                  {demo && <Fine>Демо-режим: браузер не распознаёт речь, вместо твоего голоса будет пример ответа.</Fine>}
                </>
              ) : (
                <button className="btn3d big" onClick={finish} disabled={rec !== "rec"}>
                  {rec !== "rec" ? "Считаю баллы…" : "Готово"}
                </button>
              )}
            </Card>
          </>
        )}

        {step === "score" && result && (
          <>
            <Say pose={bandPose(result.band)}>{result.band >= 7 ? "Ого, вот это речь!" : result.band >= 5.5 ? "Хорошая база! Знаю, что подтянуть" : "Не страшно, отсюда расти быстрее всего"}</Say>
            <Card>
              {result.demo && <p className="kicker">Пример оценки, не твой голос</p>}
              <div className="band">
                <b>{result.band.toFixed(1)}</b>
                <span>
                  примерный балл
                  <br />
                  IELTS Speaking
                </span>
              </div>
              <Bars criteria={result.criteria} />
              <div className="native">
                <div style={{ "--p": `${result.native}%` } as React.CSSProperties}>
                  <i />
                </div>
                <p>
                  На <b>{result.native}%</b> похоже на носителя по темпу и чистоте звуков
                </p>
              </div>
              <ul className="tips">
                {result.tips.slice(0, 3).map((t) => (
                  <li key={t.key}>
                    <b>{CRITERIA[t.key]}.</b> {t.text}
                  </li>
                ))}
              </ul>
              {result.fixes.length > 0 && (
                <div className="fixes" lang="en">
                  {result.fixes.slice(0, 3).map((f) => (
                    <p key={f.from}>
                      <s>{f.from}</s> <b>{f.to}</b>
                      <small lang="ru">{f.why}</small>
                    </p>
                  ))}
                </div>
              )}
              <details>
                <summary>Что я услышал</summary>
                <p lang="en">{result.transcript}</p>
              </details>
              <button className="btn3d big" onClick={() => go("why")}>
                Составить план
              </button>
              <button className="btn3d ghost" onClick={() => go("ask")}>
                Ответить ещё раз
              </button>
              <Fine>Считаем по темпу, паузам, словам и частым ошибкам. Точность примерно ±1 балл.</Fine>
            </Card>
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
          <Pick say={`Сейчас у тебя около ${result.band.toFixed(1)}. Какая цель?`} pose="mic" grid>
            {TARGETS.filter((t) => t > result.band).map((t) => (
              <Option key={t} on={target === t} onClick={() => (setTarget(t), go("time"))}>
                {t.toFixed(1)}
              </Option>
            ))}
            {result.band >= 8 && (
              <Option on={target === result.band} onClick={() => (setTarget(result.band), go("time"))}>
                Держать уровень
              </Option>
            )}
          </Pick>
        )}

        {step === "time" && (
          <Pick say="Сколько времени в день готов(а) говорить?" pose="mic">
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
                <li>Слабое место: {CRITERIA[result.tips[0].key].toLowerCase()}</li>
                <li>Цель: {target?.toFixed(1)}</li>
                <li>{minutes} минут в день</li>
              </ul>
            </Card>
          </>
        )}

        {step === "plan" && plan && result && (
          <>
            <Say pose="joy">{name ? `${name}, план готов!` : "Твой план готов!"}</Say>
            <Card>
              <div className="path">
                <div>
                  <small>Сейчас</small>
                  <b>{result.band.toFixed(1)}</b>
                </div>
                <div className="next">
                  <small>{dateRu(plan.nextDate)}</small>
                  <b>{plan.nextBand.toFixed(1)}</b>
                </div>
                {plan.target > plan.nextBand && (
                  <div>
                    <small>{dateRu(plan.targetDate)}</small>
                    <b>{plan.target.toFixed(1)}</b>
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
              <p className="hint-line">
                Звуки на тренировку: {plan.sounds.map((s) => `/${SOUNDS[s].ipa}/`).join(", ")}
                {!last && ". Пройди скороговорку, и я подберу их точнее"}
              </p>
              <button className="btn3d big" onClick={() => go("signup")}>
                Сохранить план
              </button>
              <Fine>Даты считаем так: около 30 часов практики на полбалла. Это ориентир, у всех по-разному.</Fine>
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

        {step === "pay" && plan && <Pay name={name} next={plan.nextBand} date={dateRu(plan.nextDate)} minutes={minutes!} onDone={() => go("done")} />}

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

        {step === "score" && clip && <ClipCard clip={clip} text="Мой ответ на IELTS Speaking" />}
      </div>
    </main>
  );
}

/* ---------- Подписка: цены Oki, оплата в демо не подключена ---------- */

function Pay({ name, next, date, minutes, onDone }: { name: string; next: number; date: string; minutes: number; onDone: () => void }) {
  const [plan, setPlan] = useState<"yearly" | "monthly">("yearly");
  const [tapped, setTapped] = useState(false);
  return (
    <>
      <Say pose="joy">
        {name}, твой следующий балл — {next.toFixed(1)}. {minutes} минут в день, ориентир {date}
      </Say>
      <Card>
        <h1>Oki Premium</h1>
        <ul className="promise check">
          <li>Разговоры с Оки без лимита</li>
          <li>Весь план и новый замер балла каждый месяц</li>
          <li>Разбор каждой ошибки и всех слабых звуков</li>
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

function Say({ pose, level, big, children }: { pose: Pose; level?: React.RefObject<number>; big?: boolean; children: ReactNode }) {
  return (
    <div className={big ? "say big" : "say"}>
      <HeroCat pose={pose} level={level} />
      <p>{children}</p>
    </div>
  );
}

const Card = ({ children }: { children: ReactNode }) => <section className="card flow-card">{children}</section>;
const Fine = ({ children }: { children: ReactNode }) => <p className="fine">{children}</p>;

function Pick({ say, pose, grid, children }: { say: string; pose: Pose; grid?: boolean; children: ReactNode }) {
  return (
    <>
      <Say pose={pose}>{say}</Say>
      <div className={grid ? "options grid" : "options"}>{children}</div>
    </>
  );
}

function Option({ icon, note, on, onClick, children }: { icon?: string; note?: string; on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button className="option" aria-pressed={on} onClick={onClick}>
      {icon && <i aria-hidden>{icon}</i>}
      <b>{children}</b>
      {note && <small>{note}</small>}
    </button>
  );
}

function Bars({ criteria }: { criteria: Record<CriterionKey, number> }) {
  return (
    <ul className="bars">
      {(Object.keys(CRITERIA) as CriterionKey[]).map((k, i) => (
        <li key={k}>
          <span>{CRITERIA[k]}</span>
          <b>{criteria[k].toFixed(1)}</b>
          <i style={{ "--p": `${(criteria[k] / 9) * 100}%`, "--d": `${i * 90}ms` } as React.CSSProperties} />
        </li>
      ))}
    </ul>
  );
}
