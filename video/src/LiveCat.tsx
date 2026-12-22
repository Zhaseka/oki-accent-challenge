import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { createCat, RIGS, type Pose } from "./CatCanvas";

// Тот же живой кот, что на сайте, но движение считается от номера кадра: рендер всегда одинаковый.
export function LiveCat({ pose, style }: { pose: Pose; style: CSSProperties & { height: number } }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const ref = useRef<HTMLCanvasElement>(null);
  const [cat, setCat] = useState<ReturnType<typeof createCat>>(null);
  const [handle] = useState(() => delayRender(`кот ${pose}`));
  const k = style.height / 900;
  const w = RIGS[pose].w;
  const size = 1116 * k;

  useEffect(() => {
    const c = createCat(ref.current!);
    if (!c) throw new Error("Нет WebGL: рендери с --gl=angle");
    const img = new Image();
    img.onload = () => {
      c.load(pose, img);
      setCat(c);
    };
    img.src = staticFile(`cat-${pose}.png`);
  }, [pose]);

  useLayoutEffect(() => {
    if (!cat) return;
    const t = frame / fps;
    const joy = pose === "joy";
    const b = (t + 0.6) % 2.1;
    const hop = joy ? Math.abs(Math.sin(t * 4.4)) : 0;
    cat.draw(pose, {
      breath: Math.sin(t * 1.9),
      tilt: Math.sin(t * 1.7) * 0.045,
      blink: b < 0.2 ? Math.sin((b / 0.2) * Math.PI) ** 0.5 : 0,
      mouth: joy ? 1 : pose === "shy" ? 0.8 : 0.75 + Math.sin(t * 2.3) * 0.15,
      gaze: [Math.sin(t * 1.1) * 9, Math.sin(t * 0.8) * 4],
      shift: [0, -hop * 34],
      squash: [1, 1 - (joy ? (1 - hop) * 0.04 : 0)],
      bones: [Math.sin(t * 2.6) * 0.14, joy ? Math.sin(t * 8.8) * 0.1 : -0.03, joy ? -Math.sin(t * 8.8 + 0.6) * 0.1 : 0.03],
    });
    continueRender(handle);
  }, [cat, frame, fps, pose, handle]);

  return (
    <div style={{ position: "absolute", width: w * k, ...style }}>
      <canvas ref={ref} width={Math.round(size)} height={Math.round(size)} style={{ position: "absolute", width: size, height: size, left: (w * k - size) / 2, top: -108 * k }} />
    </div>
  );
}
