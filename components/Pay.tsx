"use client";

import { useEffect, useState } from "react";
import { clock, DISCOUNT, discountNow, left } from "@/lib/offer";
import { PRICES } from "@/lib/plan";
import { Card, Fine, Say } from "./Flow";
import { useLang } from "./Lang";

/** Подписка: цены Oki, оплата в демо не подключена. Скидка из колеса действует, пока идёт таймер. */
export function Pay({ say, onDone }: { say: string; onDone: () => void }) {
  const { t } = useLang();
  const [plan, setPlan] = useState<"yearly" | "monthly">("yearly");
  const [tapped, setTapped] = useState(false);
  // Экран открывается только после действий человека, поэтому localStorage уже доступен.
  const [ms, setMs] = useState(() => left(discountNow()));
  useEffect(() => {
    const id = setInterval(() => setMs(left(discountNow())), 1000);
    return () => clearInterval(id);
  }, []);
  const off = ms > 0;
  const price = (id: "yearly" | "monthly") => (off ? PRICES[id].half : PRICES[id]);

  return (
    <>
      <Say pose="joy">{say}</Say>
      <Card>
        <h1>Oki Premium</h1>
        {off && (
          <p className="deal">
            <b>−{DISCOUNT}%</b> {t("твой бонус, осталось")} <time>{clock(ms)}</time>
          </p>
        )}
        <ul className="promise check">
          <li>{t("Разговоры с Оки без лимита")}</li>
          <li>{t("Весь план и новый замер уровня каждый месяц")}</li>
          <li>{t("Разбор всех слабых звуков с камерой")}</li>
        </ul>
        <div className="prices" role="radiogroup" aria-label={t("Тариф")}>
          {(["yearly", "monthly"] as const).map((id) => (
            <button key={id} role="radio" aria-checked={plan === id} onClick={() => setPlan(id)}>
              <span>
                <b>{t(PRICES[id].label)}</b>
                <small>
                  {off && <s>{t(PRICES[id].total)}</s>} {t(price(id).total)}
                </small>
              </span>
              <strong>
                {price(id).perMonth}
                <small> {t("/ мес")}</small>
              </strong>
              {id === "yearly" && <em>{t("Выгодно")}</em>}
            </button>
          ))}
        </div>
        {tapped ? (
          <div className="notice" role="status">
            <b>{t("Здесь откроется оплата")}</b>
            <p>{t("В демо она не подключена: деньги не списываются, данные карты мы не спрашиваем.")}</p>
            <button className="btn3d big" onClick={onDone}>
              {t("Продолжить")}
            </button>
          </div>
        ) : (
          <>
            <button className="btn3d big" onClick={() => setTapped(true)}>
              {t("Оформить: {price}", { price: t(price(plan).total) })}
            </button>
            <button className="btn3d ghost" onClick={onDone}>
              {t("Пока бесплатно")}
            </button>
          </>
        )}
        {off && <Fine>{t("Скидка придумана для демо: в самом Oki её сейчас нет.")}</Fine>}
        <Fine>{t("Подписка продлевается автоматически, отменить можно в любой момент. Цены с сайта okilang.app.")}</Fine>
      </Card>
    </>
  );
}
