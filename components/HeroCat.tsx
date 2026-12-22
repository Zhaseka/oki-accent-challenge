"use client";

import { useEffect, useRef, type MutableRefObject } from "react";
import type { Pose } from "@/lib/rank";

const POSES: Pose[] = ["mic", "joy", "shy"];

// Кот на холме. Все позы лежат друг на друге, видна одна: так смена не мигает, пока грузится картинка.
// Во время записи кот пружинит в такт голосу. Уровень приходит через ref, чтобы не перерисовывать React на каждом кадре.
export function HeroCat({ pose, level }: { pose: Pose; level?: MutableRefObject<number> }) {
  const body = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = body.current;
    if (!level || !el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    let smooth = 0;
    const tick = () => {
      smooth += (level.current - smooth) * 0.3;
      el.style.scale = `${1 - smooth * 0.04} ${1 + smooth * 0.12}`;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      el.style.scale = "";
    };
  }, [level]);

  return (
    <div className="hero-cat" aria-hidden>
      <div className="cat-body" ref={body}>
        {POSES.map((p) => (
          // eslint-disable-next-line @next/next/no-img-element -- уже сжатый webp, оптимизация не нужна
          <img key={p} className={p === pose ? "on" : ""} src={`/cats/${p}.webp`} alt="" />
        ))}
      </div>
    </div>
  );
}
