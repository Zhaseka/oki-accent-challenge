"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import type { Pose } from "@/lib/rank";
import { hush, isMuted, LINES, rest, setMuted, speak, unlock, type LineId } from "@/lib/voice";
import { HeroCat } from "./HeroCat";
import { useLang } from "./Lang";

const POKES: LineId[] = ["tickle", "pet"];

/** Оки целиком: живой кот, облачко с репликой и голос. */
export function Oki({
  text,
  line,
  pose,
  level,
  listening = false,
  heard,
  silent = false,
}: {
  text: string;
  /** Записанная реплика. Без неё кот говорит только текстом. */
  line?: LineId;
  pose: Pose;
  level?: RefObject<number>;
  listening?: boolean;
  heard?: number;
  /** Не говорить вслух: микрофон или камера ещё пишут. */
  silent?: boolean;
}) {
  const { lang, t } = useLang();
  const [poke, setPoke] = useState<{ id: LineId; over: string } | null>(null);
  const [muted, setMutedState] = useState(false);
  const pokes = useRef(0);
  // Реплика на поглаживание живёт, пока кот не сказал что-то новое.
  const poked = poke && poke.over === text && !listening ? poke.id : null;
  const shown = poked ? t(LINES[poked]) : text;

  useEffect(() => {
    const id = setTimeout(() => setMutedState(isMuted()));
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("click", unlock);
    return () => {
      clearTimeout(id);
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("click", unlock);
      hush();
    };
  }, []);

  useEffect(() => {
    if (listening) rest();
    else if (line && !silent) void speak(line, lang);
    else hush();
  }, [line, text, listening, silent, lang]);

  useEffect(() => {
    if (!poke) return;
    const id = setTimeout(() => setPoke(null), 3200);
    return () => clearTimeout(id);
  }, [poke]);

  function pet() {
    if (listening) return;
    const id = POKES[pokes.current++ % POKES.length];
    setPoke({ id, over: text });
    unlock();
    if (!silent) void speak(id, lang);
  }

  return (
    <>
      <HeroCat pose={pose} level={level} listening={listening} heard={heard} talk={listening ? "" : shown} onPoke={pet} />
      <div className={listening ? "bubble listening" : "bubble"}>
        <p key={shown} role="status" aria-label={shown}>
          {[...shown].map((c, i) => (
            <span key={i} style={{ "--i": i } as React.CSSProperties}>
              {c}
            </span>
          ))}
        </p>
        {!listening && (
          <button
            type="button"
            className="sound-toggle"
            aria-pressed={!muted}
            aria-label={t("Голос Оки")}
            onClick={() => {
              setMuted(!muted);
              setMutedState(!muted);
              if (muted && line && !silent) void speak(line, lang);
            }}
          >
            {muted ? "🔇" : "🔊"}
          </button>
        )}
      </div>
    </>
  );
}
