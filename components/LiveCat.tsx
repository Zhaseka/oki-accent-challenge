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
    <svg className={className} viewBox="0 0 220 196" aria-hidden>
      <path d="M38 78 L46 14 L92 50 Z" fill="#ff8a2a" />
      <path d="M182 78 L174 14 L128 50 Z" fill="#ff8a2a" />
      <path d="M50 62 L54 30 L78 50 Z" fill="#ffc9a3" />
      <path d="M170 62 L166 30 L142 50 Z" fill="#ffc9a3" />
      <ellipse cx="110" cy="112" rx="86" ry="74" fill="#ff8a2a" />
      <path d="M84 50 q6 -6 12 0 l-2 12 q-4 -3 -8 0 z" fill="#ffc98f" />
      <path d="M104 44 q6 -6 12 0 l-2 14 q-4 -3 -8 0 z" fill="#ffc98f" />
      <path d="M124 50 q6 -6 12 0 l-2 12 q-4 -3 -8 0 z" fill="#ffc98f" />
      <ellipse cx="110" cy="138" rx="44" ry="32" fill="#fff4e8" />
      <g className="cat-eyes">
        <ellipse cx="80" cy="102" rx="9" ry="11" fill="#2a1d12" />
        <ellipse cx="140" cy="102" rx="9" ry="11" fill="#2a1d12" />
        <circle cx="83" cy="98" r="3.5" fill="#fff" />
        <circle cx="143" cy="98" r="3.5" fill="#fff" />
      </g>
      <ellipse cx="62" cy="128" rx="12" ry="7" fill="#ff6f86" opacity=".35" />
      <ellipse cx="158" cy="128" rx="12" ry="7" fill="#ff6f86" opacity=".35" />
      <g stroke="#2a1d12" strokeWidth="3" strokeLinecap="round" opacity=".45">
        <path d="M58 134 L24 128" />
        <path d="M58 142 L26 148" />
        <path d="M162 134 L196 128" />
        <path d="M162 142 L194 148" />
      </g>
      <path d="M104 120 h12 l-6 7 z" fill="#ff5a6e" />
      <path d="M98 128 q6 7 12 0 q6 7 12 0" stroke="#2a1d12" strokeWidth="3.5" fill="none" strokeLinecap="round" />
      <ellipse ref={mouth} cx="110" cy="136" rx="9" ry="2" fill="#2a1d12" />
    </svg>
  );
}
