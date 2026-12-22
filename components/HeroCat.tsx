"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { useLang } from "./Lang";
import type { Pose } from "@/lib/rank";
import { voiceLevel } from "@/lib/voice";
import { createCat, RIGS } from "./CatCanvas";

const POSES: Pose[] = ["mic", "joy", "shy"];

type Props = {
  pose: Pose;
  /** Громкость микрофона: приходит через ref, чтобы не перерисовывать React на каждом кадре. */
  level?: RefObject<number>;
  /** Кот слушает: рот закрыт, голова набок, уши торчком. */
  listening?: boolean;
  /** Сколько слов уже распознано. Каждое новое слово — кивок. */
  heard?: number;
  /** Реплика в облачке: пока она печатается, кот двигает ртом. */
  talk?: string;
  onPoke?: () => void;
};

// Живой кот. Пока видеокарта не готова или анимации отключены в системе, виден обычный рисунок.
export function HeroCat({ pose, level, listening = false, heard = 0, talk = "", onPoke }: Props) {
  const { t } = useLang();
  const box = useRef<HTMLButtonElement>(null);
  const [alive, setAlive] = useState(false);
  const state = useRef({ pose, level, listening, talkUntil: 0, nodAt: -9, popAt: -9 });

  useEffect(() => {
    const s = state.current;
    if (s.pose !== pose) s.popAt = performance.now() / 1000;
    s.pose = pose;
    s.level = level;
    s.listening = listening;
  }, [pose, level, listening]);
  useEffect(() => {
    if (heard > 0) state.current.nodAt = performance.now() / 1000;
  }, [heard]);
  useEffect(() => {
    state.current.talkUntil = talk ? performance.now() / 1000 + 0.3 + talk.length * 0.05 : 0;
  }, [talk]);

  useEffect(() => {
    const host = box.current;
    if (!host || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const canvas = document.createElement("canvas");
    const cat = createCat(canvas);
    if (!cat) return;
    host.append(canvas);

    let raf = 0;
    let gone = false;
    let visible = true;
    const seen = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    seen.observe(host);
    canvas.addEventListener("webglcontextlost", () => {
      if (gone) return;
      cancelAnimationFrame(raf);
      canvas.remove();
      setAlive(false);
    });
    for (const p of POSES) {
      const img = new Image();
      img.onload = () => {
        if (gone) return;
        cat.load(p, img);
        if (p === state.current.pose) setAlive(true);
      };
      img.src = RIGS[p].src;
    }

    // Кот следит за курсором, а на телефоне иногда сам поглядывает по сторонам.
    let look: [number, number] = [0, 0];
    let pointerAt = -9;
    const onMove = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      const x = e.clientX - (r.left + r.width / 2);
      const y = e.clientY - (r.top + r.height * 0.35);
      const d = Math.hypot(x, y) || 1;
      const k = Math.min(1, d / 160);
      look = [(x / d) * 13 * k, (y / d) * 9 * k];
      pointerAt = performance.now() / 1000;
    };
    window.addEventListener("pointermove", onMove);

    const cur = { mouth: 0.5, tilt: 0, perk: 0, gx: 0, gy: 0, vol: 0 };
    let blinkAt = performance.now() / 1000 + 1.5;
    let glanceAt = 0;
    let last = performance.now() / 1000;

    const tick = (ms: number) => {
      raf = requestAnimationFrame(tick);
      if (!visible) return;
      const s = state.current;
      const t = ms / 1000;
      const dt = Math.min(0.05, Math.max(0, t - last));
      last = t;
      const size = Math.round(host.clientWidth * 1.24 * Math.min(2, window.devicePixelRatio || 1));
      if (canvas.width !== size) canvas.width = canvas.height = size;
      const ease = (from: number, to: number, speed: number) => from + (to - from) * (1 - Math.exp(-speed * dt));

      cur.vol = ease(cur.vol, s.listening ? (s.level?.current ?? 0) : 0, 14);

      const voice = voiceLevel();
      const chatter = 0.5 + 0.45 * Math.sin(t * 19) * Math.sin(t * 7.3 + 1);
      const talking = !s.listening && (voice !== null || t < s.talkUntil);
      const mouth = s.listening ? 0.06 : voice !== null ? 0.1 + voice * 1.25 : talking ? chatter : s.pose === "joy" ? 1 : 0.55;
      cur.mouth = ease(cur.mouth, mouth, talking ? 30 : 10);

      const nod = t - s.nodAt < 0.42 ? Math.sin(((t - s.nodAt) / 0.42) * Math.PI) : 0;
      const pop = t - s.popAt < 0.7 ? Math.sin((t - s.popAt) * 18) * Math.exp(-(t - s.popAt) * 6) : 0;
      const sway = s.listening ? 0.085 + Math.sin(t * 1.3) * 0.015 : talking ? Math.sin(t * 4.2) * 0.04 : Math.sin(t * 0.9) * 0.028;
      cur.tilt = ease(cur.tilt, sway, 6);
      cur.perk = ease(cur.perk, s.listening ? 1 : 0, 8);

      if (t > blinkAt + 0.2) blinkAt = t + (Math.random() < 0.2 ? 0.08 : 1.8 + Math.random() * 3);
      const b = t - blinkAt;
      const blink = b > 0 && b < 0.2 ? Math.sin((b / 0.2) * Math.PI) ** 0.5 : 0;

      if (t - pointerAt > 2.5 && t > glanceAt) {
        look = Math.random() < 0.5 ? [0, 0] : [(Math.random() - 0.3) * 18, (Math.random() - 0.4) * 8];
        glanceAt = t + 1.4 + Math.random() * 2;
      }
      cur.gx = ease(cur.gx, s.listening ? 0 : look[0], 12);
      cur.gy = ease(cur.gy, s.listening ? 0 : look[1], 12);

      const joy = s.pose === "joy";
      const hop = joy ? Math.abs(Math.sin(t * 4.4)) : 0;
      const ears = cur.perk * (0.1 + Math.sin(t * 9) * 0.02 + cur.vol * 0.12);
      const flick = Math.sin(t * 0.7) > 0.96 ? Math.sin(t * 40) * 0.06 : 0;
      cat.draw(cat.ready(s.pose) ? s.pose : "mic", {
        breath: Math.sin(t * 1.9),
        tilt: cur.tilt,
        blink,
        mouth: cur.mouth,
        gaze: [cur.gx, cur.gy],
        shift: [0, nod * 14 - hop * 34],
        squash: [1 - pop * 0.1 - cur.vol * 0.03, 1 + pop * 0.14 + cur.vol * 0.06 - nod * 0.025 - (joy ? (1 - hop) * 0.04 : 0)],
        bones: [
          Math.sin(t * (s.listening ? 3.4 : 2)) * (joy ? 0.16 : 0.13),
          joy ? Math.sin(t * 8.8) * 0.1 : -ears,
          joy ? -Math.sin(t * 8.8 + 0.6) * 0.1 : ears + flick,
        ],
      });
    };
    raf = requestAnimationFrame(tick);

    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      seen.disconnect();
      window.removeEventListener("pointermove", onMove);
      canvas.remove();
      cat.dispose();
    };
  }, []);

  return (
    <button type="button" ref={box} className={alive ? "hero-cat alive" : "hero-cat"} onClick={onPoke} aria-label={t("Погладить Оки")}>
      {POSES.map((p) => (
        // eslint-disable-next-line @next/next/no-img-element -- уже сжатый webp, оптимизация не нужна
        <img key={p} className={p === pose ? "on" : ""} src={`/cats/${p}.webp`} alt="" />
      ))}
    </button>
  );
}
