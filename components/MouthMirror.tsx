"use client";

import { useEffect, useRef, useState } from "react";
import type { FaceLandmarker } from "@mediapipe/tasks-vision";
import { featuresFrom, matchSound, type Sound } from "@/lib/sounds";
import { useLang } from "./Lang";
import { MouthDiagram } from "./MouthDiagram";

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

export function MouthMirror({ sound, onClose }: { sound: Sound; onClose: () => void }) {
  const { t } = useLang();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [match, setMatch] = useState(0);
  const [rules, setRules] = useState<{ label: string; ok: boolean }[]>([]);
  const [nailedKey, setNailedKey] = useState<string | null>(null);
  const nailed = nailedKey === sound.key;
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
    let holdSince = 0;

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
      const video = videoRef.current!;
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
        const canvas = canvasRef.current!;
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
        setRules(m.perRule.map((r) => ({ label: r.rule.label, ok: r.score > 0.85 })));
        if (smooth > 0.8) {
          holdSince ||= now;
          if (now - holdSince > 700) setNailedKey(soundRef.current.key);
        } else holdSince = 0;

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
  }, []);

  const pct = Math.round(match * 100);

  return (
    <div className="mirror">
      <div className="mirror-head">
        <h3>
          {t("Поставь рот для")} <span className="ipa">/{sound.ipa}/</span>
        </h3>
        <button className="icon-btn" onClick={onClose} aria-label={t("Закрыть зеркало")}>
          ✕
        </button>
      </div>

      <div className="mirror-grid">
        <figure className="mirror-pane">
          <div className="video-wrap">
            <video ref={videoRef} playsInline muted />
            <canvas ref={canvasRef} />
            {status !== "running" && (
              <div className="video-msg">
                {status === "loading" && t("Включаем камеру…")}
                {status === "no-face" && t("Не видим лицо. Подвинься ближе к камере")}
                {status === "denied" && t("Нет доступа к камере. Разреши его в настройках браузера")}
                {status === "error" && t("Не удалось загрузить модель лица. Проверь интернет")}
              </div>
            )}
          </div>
          <figcaption>{t("Ты")}</figcaption>
        </figure>
        <figure className="mirror-pane target">
          <MouthDiagram shape={sound.shape} size={150} />
          <figcaption>{t("Как надо")}</figcaption>
        </figure>
      </div>

      <div className="meter" aria-label={t("Совпадение {n}%", { n: pct })}>
        <div className="meter-fill" style={{ width: `${pct}%`, background: pct > 80 ? "var(--good)" : pct > 55 ? "var(--mid)" : "var(--bad)" }} />
        <span>{nailed ? t("Есть! Теперь скажи «{word}»", { word: sound.example }) : t("Совпадение {n}%", { n: pct })}</span>
      </div>
      <ul className="rules">
        {(rules.length ? rules : sound.rules.map((r) => ({ label: r.label, ok: false }))).map((r) => (
          <li key={r.label} className={r.ok ? "ok" : ""}>
            {r.ok ? "✓" : "○"} {t(r.label)}
          </li>
        ))}
      </ul>
      <p className="tip">{t(sound.tip)}</p>
      <p className="fine">{t("Форма рта оценивается эвристикой по 52 точкам мимики MediaPipe. Это подсказка, а не чтение по губам.")}</p>
    </div>
  );
}
