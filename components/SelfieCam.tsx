"use client";

import { useEffect, useRef, useState } from "react";
import type { Pose } from "@/lib/rank";
import { useLang } from "./Lang";

const W = 720;
const H = 1280;
const STAMP_MS = 2400;

export type CamPhase = "preview" | "rec" | "stamp";
export type Stamp = { big: string; small: string; pose: Pose };
export type Clip = { url: string; file: File; silent: boolean };

const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent);

function pickMime() {
  const list = ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"];
  return list.find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
}

function wrap(g: CanvasRenderingContext2D, text: string, max: number) {
  const lines: string[] = [];
  let line = "";
  for (const w of text.split(" ")) {
    const next = line ? `${line} ${w}` : w;
    if (line && g.measureText(next).width > max) {
      lines.push(line);
      line = w;
    } else line = next;
  }
  return line ? [...lines, line] : lines;
}

/**
 * Снимает человека вертикальным роликом, готовым для TikTok: лицо, фраза на экране, а в конце плашка с баллом.
 * Кадр собирается на canvas, поэтому подписи уже внутри видео. Ничего никуда не отправляется.
 * На iPhone второй поток микрофона ломает распознавание речи в Safari, поэтому там ролик без звука.
 */
export function SelfieCam({ phase, caption, stamp, onClip }: { phase: CamPhase; caption: string; stamp: Stamp | null; onClip: (c: Clip) => void }) {
  const { t } = useLang();
  const canvas = useRef<HTMLCanvasElement>(null);
  const now = useRef({ phase, caption, stamp, onClip });
  const recorder = useRef<MediaRecorder | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "denied">("loading");

  useEffect(() => {
    now.current = { phase, caption, stamp, onClip };
  }, [phase, caption, stamp, onClip]);

  useEffect(() => {
    let raf = 0;
    let dead = false;
    let stream: MediaStream | null = null;
    const video = document.createElement("video");
    video.playsInline = true;
    video.muted = true;
    const cats = Object.fromEntries(
      (["mic", "joy", "shy"] as Pose[]).map((p) => {
        const img = new Image();
        img.src = `/cats/${p}.webp`;
        return [p, img];
      }),
    ) as Record<Pose, HTMLImageElement>;

    const draw = () => {
      raf = requestAnimationFrame(draw);
      const c = canvas.current;
      const g = c?.getContext("2d");
      if (!c || !g || video.readyState < 2) return;
      const font = getComputedStyle(c).fontFamily;
      const { phase, caption, stamp } = now.current;

      // Кадр камеры зеркально, с обрезкой под 9:16.
      const k = Math.max(W / video.videoWidth, H / video.videoHeight);
      const vw = video.videoWidth * k;
      const vh = video.videoHeight * k;
      g.save();
      g.translate(W, 0);
      g.scale(-1, 1);
      g.drawImage(video, (W - vw) / 2, (H - vh) / 2, vw, vh);
      g.restore();

      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillStyle = "#fbf6ef";
      g.beginPath();
      g.roundRect(W / 2 - 190, 44, 380, 72, 30);
      g.fill();
      g.fillStyle = "#ff5300";
      g.font = `800 32px ${font}`;
      g.fillText("Oki Accent Challenge", W / 2, 82, 340);

      if (stamp && phase === "stamp") {
        g.fillStyle = "rgba(15, 50, 100, 0.45)";
        g.fillRect(0, 0, W, H);
        g.fillStyle = "#fbf6ef";
        g.beginPath();
        g.roundRect(70, 470, W - 140, 470, 56);
        g.fill();
        const cat = cats[stamp.pose];
        if (cat.complete && cat.naturalWidth) {
          const ch = 330;
          const cw = (cat.naturalWidth / cat.naturalHeight) * ch;
          g.drawImage(cat, (W - cw) / 2, 200, cw, ch);
        }
        g.fillStyle = "#ff5300";
        g.font = `800 210px ${font}`;
        g.fillText(stamp.big, W / 2, 660);
        g.fillStyle = "#1f1a17";
        g.font = `800 42px ${font}`;
        wrap(g, stamp.small, W - 220).forEach((l, i) => g.fillText(l, W / 2, 810 + i * 52));
        return;
      }

      g.font = `800 44px ${font}`;
      const lines = wrap(g, caption, W - 150);
      const boxH = lines.length * 56 + 60;
      g.fillStyle = "rgba(251, 246, 239, 0.94)";
      g.beginPath();
      g.roundRect(40, H - 60 - boxH, W - 80, boxH, 36);
      g.fill();
      g.fillStyle = "#1f1a17";
      lines.forEach((l, i) => g.fillText(l, W / 2, H - 60 - boxH + 58 + i * 56));
      if (phase === "rec") {
        g.fillStyle = "#ff3b1f";
        g.beginPath();
        g.arc(W - 60, 80, 15, 0, Math.PI * 2);
        g.fill();
      }
    };

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: isIos() ? false : true,
        });
      } catch {
        if (!dead) setState("denied");
        return;
      }
      if (dead) return stream.getTracks().forEach((t) => t.stop());
      video.srcObject = stream;
      await video.play().catch(() => {});
      raf = requestAnimationFrame(draw);

      const out = canvas.current!.captureStream(30);
      stream.getAudioTracks().forEach((t) => out.addTrack(t));
      recorder.current = new MediaRecorder(out, { mimeType: pickMime() || undefined, videoBitsPerSecond: 4_000_000 });
      const silent = stream.getAudioTracks().length === 0;
      let chunks: Blob[] = [];
      recorder.current.onstart = () => (chunks = []);
      recorder.current.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      recorder.current.onstop = () => {
        // Сохраняем только доведённую до балла запись: прерванные выбрасываем.
        if (dead || now.current.phase !== "stamp" || !chunks.length) return;
        const type = (recorder.current?.mimeType || "video/webm").split(";")[0];
        const file = new File(chunks, `oki-accent.${type.includes("mp4") ? "mp4" : "webm"}`, { type });
        now.current.onClip({ url: URL.createObjectURL(file), file, silent });
      };
      setState("ready");
    })();

    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      if (recorder.current && recorder.current.state !== "inactive") recorder.current.stop();
      recorder.current = null;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  useEffect(() => {
    const r = recorder.current;
    if (state !== "ready" || !r) return;
    if (phase === "rec" && r.state === "inactive") r.start(500);
    if (phase === "preview" && r.state !== "inactive") r.stop();
    if (phase === "stamp" && r.state !== "inactive") {
      const id = setTimeout(() => r.state !== "inactive" && r.stop(), STAMP_MS);
      return () => clearTimeout(id);
    }
  }, [phase, state]);

  return (
    <div className="selfie">
      <canvas ref={canvas} width={W} height={H} role="img" aria-label={t("Твоя камера")} />
      {state !== "ready" && <p>{state === "denied" ? t("Нет доступа к камере. Разреши его в браузере, ответить можно и без неё") : t("Включаем камеру…")}</p>}
    </div>
  );
}

/** Готовый ролик: посмотреть, сохранить или отправить. */
export function ClipCard({ clip, text }: { clip: Clip; text: string }) {
  const { t } = useLang();
  const [shareable] = useState(() => !!navigator.canShare?.({ files: [clip.file] }));
  return (
    <section className="block clip">
      <h2>{t("Твоё видео готово")}</h2>
      <video src={clip.url} controls playsInline loop />
      <div className="clip-side">
        <p className="context">
          {t("Фраза и балл уже на видео.")} {clip.silent && `${t("На iPhone оно пока пишется без звука.")} `}
          {t("Файл остался на твоём устройстве, мы его не получаем.")}
        </p>
        {shareable && (
          <button className="btn3d big" onClick={() => navigator.share({ files: [clip.file], text }).catch(() => {})}>
            {t("Поделиться видео")}
          </button>
        )}
        <a className={shareable ? "btn3d ghost" : "btn3d big"} href={clip.url} download={clip.file.name}>
          {t("Сохранить видео")}
        </a>
      </div>
    </section>
  );
}
