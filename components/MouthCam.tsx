"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import type { FaceLandmarker } from "@mediapipe/tasks-vision";
import type { MouthCheck } from "@/lib/practice";
import { featuresFrom, matchSound, type Sound } from "@/lib/sounds";
import { useLang } from "./Lang";

const WASM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm";
const MODEL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

let landmarkerPromise: Promise<FaceLandmarker> | null = null;

function loadLandmarker() {
  landmarkerPromise ??= (async () => {
    const { FaceLandmarker, FilesetResolver } = await import("@mediapipe/tasks-vision");
    const fileset = await FilesetResolver.forVisionTasks(WASM);
    const opts = (delegate: "GPU" | "CPU") => ({
      baseOptions: { modelAssetPath: MODEL, delegate },
      outputFaceBlendshapes: true,
      runningMode: "VIDEO" as const,
      numFaces: 1,
    });
    try {
      return await FaceLandmarker.createFromOptions(fileset, opts("GPU"));
    } catch {
      return await FaceLandmarker.createFromOptions(fileset, opts("CPU"));
    }
  })();
  landmarkerPromise.catch(() => (landmarkerPromise = null));
  return landmarkerPromise;
}

type Status = "loading" | "running" | "no-face" | "denied" | "error";

const checks = (m: ReturnType<typeof matchSound>): MouthCheck[] => m.perRule.map((r) => ({ label: r.rule.label, ok: r.score > 0.85 }));

/** Пока on, камера копит кадры. Потом из них берём тот, где рот ближе всего к нужной форме: сам звук длится доли секунды. */
export type MouthSample = { on: boolean; frames: { at: number; total: number; rules: MouthCheck[] }[] };

/** Лучший кадр за время слова. Слово стоит в середине фразы, поэтому края, где звучат say и again, отбрасываем. */
export function bestFrame({ frames }: MouthSample, span?: [number, number]) {
  const len = span ? span[1] - span[0] : 0;
  const inside = span ? frames.filter((f) => f.at >= span[0] + len * 0.2 && f.at <= span[0] + len * 0.75) : frames;
  return (inside.length ? inside : frames).reduce<MouthSample["frames"][number] | null>((a, b) => (a && a.total >= b.total ? a : b), null);
}

export function MouthCam({ sound, sample }: { sound: Sound; sample: RefObject<MouthSample> }) {
  const { t } = useLang();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [match, setMatch] = useState(0);
  const [rules, setRules] = useState<{ label: string; ok: boolean }[]>([]);
  const soundRef = useRef(sound);

  useEffect(() => {
    soundRef.current = sound;
  }, [sound]);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let raf = 0;
    let cancelled = false;
    let lastRun = 0;
    let smooth = 0;

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
      } catch {
        if (!cancelled) setStatus("denied");
        return;
      }
      const video = videoRef.current;
      if (cancelled || !video) return stream.getTracks().forEach((x) => x.stop());
      video.srcObject = stream;
      await video.play().catch(() => {});

      let lm: FaceLandmarker;
      try {
        lm = await loadLandmarker();
      } catch {
        if (!cancelled) setStatus("error");
        return;
      }
      const { FaceLandmarker: FL } = await import("@mediapipe/tasks-vision");
      if (cancelled) return;
      setStatus("running");

      const loop = (now: number) => {
        raf = requestAnimationFrame(loop);
        // ~15 кадров в секунду хватает для обратной связи и не душит слабые телефоны.
        if (now - lastRun < 66 || video.readyState < 2) return;
        lastRun = now;
        const res = lm.detectForVideo(video, now);
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d")!;
        if (canvas.width !== video.videoWidth) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
        }
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        const face = res.faceLandmarks?.[0];
        const shapes = res.faceBlendshapes?.[0]?.categories;
        if (!face || !shapes) {
          setStatus("no-face");
          smooth *= 0.9;
          setMatch(smooth);
          return;
        }
        setStatus("running");

        const m = matchSound(soundRef.current, featuresFrom(shapes));
        smooth = smooth * 0.6 + m.total * 0.4;
        setMatch(smooth);
        setRules(checks(m));
        const s = sample.current;
        if (s.on) s.frames.push({ at: performance.now(), total: m.total, rules: checks(m) });

        const color = smooth > 0.8 ? "#1fae6b" : smooth > 0.55 ? "#f2a516" : "#ff5a4f";
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(2, canvas.width / 220);
        ctx.lineCap = "round";
        ctx.beginPath();
        for (const { start, end } of FL.FACE_LANDMARKS_LIPS) {
          const a = face[start];
          const b = face[end];
          ctx.moveTo(a.x * canvas.width, a.y * canvas.height);
          ctx.lineTo(b.x * canvas.width, b.y * canvas.height);
        }
        ctx.stroke();
      };
      raf = requestAnimationFrame(loop);
    })();

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [sample]);

  const pct = Math.round(match * 100);

  const live = rules.length === sound.rules.length ? rules : sound.rules.map((r) => ({ label: r.label, ok: false }));

  return (
    <figure className="mirror-pane">
      <div className="video-wrap">
        <video ref={videoRef} playsInline muted />
        <canvas ref={canvasRef} />
        {status !== "running" && (
          <div className="video-msg">
            {status === "loading" && t("Включаем камеру…")}
            {status === "no-face" && t("Не видим лицо. Подвинься ближе к камере")}
            {status === "denied" && t("Камера выключена. Можно тренироваться и на слух")}
            {status === "error" && t("Не удалось загрузить модель лица. Проверь интернет")}
          </div>
        )}
        {status === "running" && (
          <div className="cam-meter" role="img" aria-label={t("Совпадение {n}%", { n: pct })}>
            <i style={{ inlineSize: `${pct}%`, background: pct > 80 ? "#1fae6b" : pct > 55 ? "#f2a516" : "#ff5a4f" }} />
          </div>
        )}
      </div>
      <figcaption>{t("Ты")}</figcaption>
      {status === "running" && (
        <ul className="rules">
          {live.map((r) => (
            <li key={r.label} className={r.ok ? "ok" : ""}>
              {r.ok ? "✓" : "○"} {t(r.label)}
            </li>
          ))}
        </ul>
      )}
    </figure>
  );
}
