"use client";

import Link from "next/link";
import { LEADERS } from "@/lib/leaders";
import { useLang } from "./Lang";

const MEDALS = ["🥇", "🥈", "🥉"];

/** Лидерборд с демо-данными. После записи в него встаёт строка с настоящим баллом человека. */
export function Leaderboard({ score }: { score?: number }) {
  const { t } = useLang();
  const rows = [
    ...LEADERS.map((l) => ({ ...l, me: false })),
    ...(score === undefined ? [] : [{ name: "Ты", score, months: 0, me: true }]),
  ].sort((a, b) => b.score - a.score || Number(b.me) - Number(a.me));
  const mine = rows.findIndex((r) => r.me);
  const above = mine > 0 ? rows[mine - 1] : null;
  const months = (n: number) => String(n).replace(".", ",");

  return (
    <section className="block leaders">
      <h2>{t("Кто звучит лучше всех")}</h2>
      <div className="board">
        <p className="demo-tag">{t("Демо: люди и баллы придуманы")}</p>
        <ol>
          {rows.map((r, i) => (
            <li key={r.me ? "me" : r.name} className={r.me ? "me" : ""} aria-current={r.me || undefined}>
              <span className="place">{MEDALS[i] ?? i + 1}</span>
              <span className="who">
                <b>{t(r.name)}</b>
                <small>{r.me ? (above ? t("до места выше: {n}", { n: above.score - r.score + 1 }) : t("первое место!")) : t("{n} мес с Оки", { n: months(r.months) })}</small>
              </span>
              <strong>{r.score}</strong>
            </li>
          ))}
        </ol>
        <div className="board-cta">
          <p>
            <b>{t("Хочешь так же?")}</b>
            {t("Забери пошаговый план и крутани колесо бонусов. Бонус действует 10 минут после открытия.")}
          </p>
          <Link className="btn3d big" href="/bonus">
            {t("Открыть план и бонус")}
          </Link>
        </div>
      </div>
    </section>
  );
}
