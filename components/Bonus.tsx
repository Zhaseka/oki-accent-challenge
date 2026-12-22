"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { clock, DISCOUNT, left, readOffer, saveOffer, SECTORS, WIN, type Offer } from "@/lib/offer";
import { Confetti } from "./Confetti";
import { Card, Fine, Say } from "./Flow";
import { LangSwitch, useLang } from "./Lang";
import { Pay } from "./Pay";

const SPIN_MS = 4600;
type Step = "wheel" | "pay" | "done";

/** Ссылка из лидерборда: 10 минут, колесо, оплата со скидкой и пошаговый план. */
export function Bonus() {
  const { t } = useLang();
  const [offer, setOffer] = useState<Offer | null>(null);
  const [ms, setMs] = useState(0);
  const [step, setStep] = useState<Step>("wheel");
  const [spinning, setSpinning] = useState(false);

  useEffect(() => {
    const id = setTimeout(() => {
      const o = readOffer() ?? { at: Date.now(), won: false };
      saveOffer(o);
      setOffer(o);
      setMs(left(o));
    });
    return () => clearTimeout(id);
  }, []);

  useEffect(() => {
    if (!offer) return;
    const id = setInterval(() => setMs(left(offer)), 1000);
    return () => clearInterval(id);
  }, [offer]);

  useEffect(() => {
    if (!spinning || !offer) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const id = setTimeout(
      () => {
        const o = { ...offer, won: true };
        saveOffer(o);
        setOffer(o);
        setSpinning(false);
      },
      calm ? 0 : SPIN_MS,
    );
    return () => clearTimeout(id);
  }, [spinning, offer]);

  function restart() {
    const o = { at: Date.now(), won: false };
    saveOffer(o);
    setOffer(o);
    setMs(left(o));
  }

  function go(s: Step) {
    setStep(s);
    window.scrollTo({ top: 0 });
  }

  const won = offer?.won ?? false;
  const expired = offer !== null && ms === 0 && !spinning;

  return (
    <main className="page flow">
      <div className="sky" aria-hidden>
        <i className="cloud c1" />
        <i className="cloud c2" />
      </div>
      <header className="flow-bar">
        {step === "pay" ? (
          <button className="flow-back" onClick={() => go("wheel")} aria-label={t("Назад")}>
            ←
          </button>
        ) : (
          <Link className="flow-back" href="/" aria-label={t("К челленджу")}>
            ✕
          </Link>
        )}
        <p className={ms > 0 && ms < 60_000 ? "countdown hurry" : "countdown"} role="timer">
          {offer && step !== "done" ? (expired ? t("Время вышло") : t("Бонус сгорит через {time}", { time: clock(ms) })) : " "}
        </p>
        <LangSwitch />
      </header>

      <div className="flow-body" key={step}>
        {step === "wheel" && (
          <>
            <Say pose={expired ? "shy" : won ? "joy" : "mic"}>
              {expired ? t("Не успели! Но план никуда не делся") : won ? t("Мяу! Минус {n}%!", { n: DISCOUNT }) : spinning ? t("Крутится, крутится…") : t("Крутани колесо, там бонус к плану!")}
            </Say>
            <Card>
              {expired ? (
                <>
                  <h1>{t("10 минут прошли")}</h1>
                  <p className="hint-line">{t("Бонус больше не действует, цена обычная. План можно составить бесплатно.")}</p>
                  <Link className="btn3d big" href="/plan">
                    {t("Составить план")}
                  </Link>
                  <button className="btn3d ghost" onClick={restart}>
                    {t("Запустить демо заново")}
                  </button>
                </>
              ) : (
                <>
                  <h1>{won ? t("Твой бонус: −{n}% на Premium", { n: DISCOUNT }) : t("Колесо бонусов")}</h1>
                  <Wheel turned={won || spinning} spinning={spinning} />
                  {won && <Confetti />}
                  {won ? (
                    <button className="btn3d big" onClick={() => go("pay")}>
                      {t("Забрать −{n}% и план", { n: DISCOUNT })}
                    </button>
                  ) : (
                    <button className="btn3d big" onClick={() => setSpinning(true)} disabled={!offer || spinning}>
                      {t("Крутить")}
                    </button>
                  )}
                  <Fine>{t("Это демо: колесо у всех останавливается на −{n}%, а скидка придумана. В самом Oki её сейчас нет.", { n: DISCOUNT })}</Fine>
                </>
              )}
            </Card>
          </>
        )}

        {step === "pay" && <Pay say={t("Premium открывает весь план. Бонус уже в цене!")} onDone={() => go("done")} />}

        {step === "done" && (
          <>
            <Say pose="joy" big>
              {t("А теперь соберём твой план!")}
            </Say>
            <Card>
              <h1>{t("Пошаговый план за минуту")}</h1>
              <ol className="promise">
                <li>{t("Прочитай три фразы, узнай уровень")}</li>
                <li>{t("Выбери цель и минуты в день")}</li>
                <li>{t("Получи задания на день и на месяц")}</li>
              </ol>
              <Link className="btn3d big" href="/plan">
                {t("Составить план")}
              </Link>
            </Card>
          </>
        )}
      </div>
    </main>
  );
}

/* ---------- Колесо ---------- */

const N = SECTORS.length;
const STEP = 360 / N;
const FILL = ["#ffe1c7", "#ff5300", "#bfe0fb", "#ffc23a"];
const at = (deg: number, r: number) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return `${(100 + r * Math.cos(a)).toFixed(2)} ${(100 + r * Math.sin(a)).toFixed(2)}`;
};

function Wheel({ turned, spinning }: { turned: boolean; spinning: boolean }) {
  const { t } = useLang();
  // Пять оборотов и остановка так, чтобы середина выигрышного сектора встала под стрелку.
  const angle = turned ? 360 * 5 - (WIN + 0.5) * STEP : 0;
  return (
    <div className="wheel">
      <svg
        viewBox="0 0 200 200"
        role="img"
        aria-label={t("Колесо бонусов")}
        style={{ rotate: `${angle}deg`, transition: spinning ? `rotate ${SPIN_MS}ms cubic-bezier(0.12, 0.75, 0.12, 1)` : "none" }}
      >
        <circle cx="100" cy="100" r="99" fill="#fff" />
        {SECTORS.map((s, i) => (
          <g key={s}>
            <path d={`M100 100 L${at(i * STEP, 93)} A93 93 0 0 1 ${at((i + 1) * STEP, 93)} Z`} fill={FILL[i % FILL.length]} />
            <text transform={`rotate(${(i + 0.5) * STEP} 100 100)`} x="100" y="34" textAnchor="middle" fill={i % FILL.length === 1 ? "#fff" : "#1f1a17"}>
              {t(s)}
            </text>
          </g>
        ))}
        <circle cx="100" cy="100" r="17" fill="#fff" />
        <circle cx="100" cy="100" r="11" fill="#ff7900" />
      </svg>
      <i aria-hidden />
    </div>
  );
}
