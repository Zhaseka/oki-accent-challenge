"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { azureAvailable, browserSpeechAvailable, type Source } from "@/lib/assess";
import { SOUNDS, type SoundKey } from "@/lib/sounds";
import { Say } from "./Flow";
import { LangSwitch, useLang } from "./Lang";
import { SoundTrainer } from "./SoundTrainer";

const KEYS = Object.keys(SOUNDS) as SoundKey[];

/** Тренировка без раунда: выбираешь любой звук и сразу говоришь на камеру. */
export function Train() {
  const { t } = useLang();
  const [mode, setMode] = useState<Source | null>(null);
  const [key, setKey] = useState<SoundKey>("th");
  const sound = SOUNDS[key];

  useEffect(() => {
    (async () => {
      if (new URLSearchParams(location.search).has("demo")) return setMode("demo");
      if (await azureAvailable()) return setMode("azure");
      setMode(browserSpeechAvailable() ? "browser" : "demo");
    })();
  }, []);

  return (
    <main className="page flow">
      <div className="sky" aria-hidden>
        <i className="cloud c1" />
        <i className="cloud c2" />
      </div>
      <header className="flow-bar">
        <Link className="flow-back" href="/" aria-label={t("К челленджу")}>
          ✕
        </Link>
        <p className="countdown">{t("Тренировка звуков")}</p>
        <LangSwitch />
      </header>
      <div className="flow-body">
        <Say pose="mic">{t("Выбери звук, послушай и повтори за мной!")}</Say>
        <div className="sound-pick" role="radiogroup" aria-label={t("Звук")}>
          {KEYS.map((k) => (
            <button key={k} role="radio" aria-checked={k === key} aria-label={t(SOUNDS[k].title)} onClick={() => setKey(k)}>
              <span className="ipa">/{SOUNDS[k].ipa}/</span>
              <small lang="en">{SOUNDS[k].example}</small>
            </button>
          ))}
        </div>
        {mode && <SoundTrainer sound={sound} mode={mode} />}
      </div>
    </main>
  );
}
