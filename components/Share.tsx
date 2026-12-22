"use client";

import { useEffect, useState } from "react";
import { encodeChallenge, NO_NAME } from "@/lib/challenge";
import type { Level } from "@/lib/level";
import type { SoundKey } from "@/lib/sounds";
import { store } from "@/lib/store";
import { useLang } from "./Lang";

/** Вызов другу: карточка с баллом и ссылка, по которой друг читает те же пять фраз. */
export function Share({
  score,
  level,
  twisterId,
  weakKey,
}: {
  score: number;
  level: Level;
  twisterId: string;
  weakKey?: SoundKey;
}) {
  const { lang, t } = useLang();
  // Блок появляется только после записи, на клиенте, поэтому localStorage и location доступны сразу.
  const [name, setName] = useState(() => store.get("oki-name"));
  const code = encodeChallenge({
    n: name || NO_NAME,
    s: score,
    t: twisterId,
    w: weakKey,
    l: lang,
  });
  // Превью карточки обновляем с паузой, а не на каждую букву имени.
  const [previewCode, setPreviewCode] = useState(code);
  useEffect(() => {
    const id = setTimeout(() => setPreviewCode(code), 450);
    return () => clearTimeout(id);
  }, [code]);
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(id);
  }, [toast]);
  const url = `${location.origin}/c/${code}`;
  const text = t("Мой английский звучит на {level}: в среднем {score} из 100 за 5 фраз. Побьёшь?", { level, score });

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
      setToast(t("Ссылка скопирована. Отправь другу"));
    } catch {
      setToast(url);
    }
  }

  return (
    <section className="block share">
      <h2>{t("Брось вызов другу")}</h2>
      <p className="context">{t("Друг откроет ссылку, прочитает те же 5 фраз и увидит, у кого средний балл выше.")}</p>
      {/* eslint-disable-next-line @next/next/no-img-element -- динамическая PNG-карточка, оптимизация не нужна */}
      <img
        className="share-card"
        src={`/api/og?v=10&d=${previewCode}`}
        alt={t("Карточка результата: {score} из 100", { score })}
        width={1200}
        height={630}
      />
      <label className="name">
        {t("Имя на карточке")}
        <input
          value={name}
          maxLength={18}
          placeholder={t("Например, Айгерим")}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => store.set("oki-name", name)}
        />
      </label>
      <div className="action">
        <button className="btn3d big" onClick={challengeFriend}>
          {t("Бросить вызов")}
        </button>
      </div>
      <nav className="share-links" aria-label={t("Другие способы поделиться")}>
        <a href={`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">
          Telegram
        </a>
        <a href={`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`} target="_blank" rel="noreferrer">
          WhatsApp
        </a>
        <a href={`/api/og?v=10&d=${code}&f=story`} download="oki-accent.png">
          {t("Картинка для Stories")}
        </a>
        <button className="link" onClick={copy}>
          {t("Скопировать ссылку")}
        </button>
      </nav>
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </section>
  );
}
