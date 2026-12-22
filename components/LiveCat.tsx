"use client";

import { useEffect, useRef, type MutableRefObject } from "react";

// Кот, который выглядывает из-за окна: моргает сам по себе, а во время записи открывает рот в такт голосу.
// Уровень звука приходит через ref, чтобы не перерисовывать React на каждом кадре.
export function LiveCat({ level, className }: { level?: MutableRefObject<number>; className?: string }) {
  const mouth = useRef<SVGEllipseElement>(null);

  useEffect(() => {
    if (!level) return;
    const el = mouth.current;
    let raf = 0;
    let smooth = 0;
    const tick = () => {
      smooth += (level.current - smooth) * 0.35;
      el?.setAttribute("ry", String(2 + smooth * 16));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      el?.setAttribute("ry", "2");
    };
  }, [level]);

  return (
    <svg className={className} viewBox="0 0 220 150" aria-hidden>
      <path d="M38 78 L46 14 L92 50 Z" fill="#ff8a2a" />
      <path d="M182 78 L174 14 L128 50 Z" fill="#ff8a2a" />
      <path d="M50 62 L54 30 L78 50 Z" fill="#ffc9a3" />
      <path d="M170 62 L166 30 L142 50 Z" fill="#ffc9a3" />
      <ellipse cx="110" cy="112" rx="86" ry="74" fill="#ff8a2a" />
      <path d="M110 40 q-8 14 0 26 q8 -12 0 -26" fill="#e46e12" />
      <ellipse cx="110" cy="138" rx="44" ry="32" fill="#fff4e8" />
      <g className="cat-eyes">
        <ellipse cx="80" cy="102" rx="9" ry="11" fill="#2a1d12" />
        <ellipse cx="140" cy="102" rx="9" ry="11" fill="#2a1d12" />
        <circle cx="83" cy="98" r="3.5" fill="#fff" />
        <circle cx="143" cy="98" r="3.5" fill="#fff" />
      </g>
      <path d="M104 120 h12 l-6 7 z" fill="#ff5a6e" />
      <ellipse ref={mouth} cx="110" cy="136" rx="9" ry="2" fill="#2a1d12" />
    </svg>
  );
}
