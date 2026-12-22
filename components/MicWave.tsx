"use client";

import { useEffect, useRef, type MutableRefObject } from "react";

// Живая звуковая волна во время записи. Берёт отдельный поток микрофона через Web Audio.
// На iPhone и iPad второй поток микрофона мешает распознаванию речи в Safari, поэтому там
// (и в демо-режиме) волна рисуется по мягкой синтетической огибающей.
export function MicWave({ level, simulate }: { level: MutableRefObject<number>; simulate: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let raf = 0;
    let stream: MediaStream | null = null;
    let ctx: AudioContext | null = null;
    let analyser: AnalyserNode | null = null;
    let data: Uint8Array<ArrayBuffer> | null = null;
    let stopped = false;
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);

    (async () => {
      if (simulate || ios) return;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false } });
        if (stopped) return stream.getTracks().forEach((t) => t.stop());
        ctx = new AudioContext();
        analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        ctx.createMediaStreamSource(stream).connect(analyser);
        data = new Uint8Array(new ArrayBuffer(analyser.fftSize));
      } catch {
        // Без доступа к микрофону остаётся синтетическая волна.
      }
    })();

    const BARS = 36;
    const hist = new Array<number>(BARS).fill(0);
    let t = 0;

    const draw = () => {
      raf = requestAnimationFrame(draw);
      const c = canvas.current;
      if (!c) return;
      const dpr = window.devicePixelRatio || 1;
      const w = c.clientWidth;
      const h = c.clientHeight;
      if (c.width !== w * dpr) {
        c.width = w * dpr;
        c.height = h * dpr;
      }
      let v: number;
      if (analyser && data) {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (const x of data) sum += ((x - 128) / 128) ** 2;
        v = Math.min(1, Math.sqrt(sum / data.length) * 4.5);
      } else {
        t += 1 / 60;
        v = Math.max(0, 0.35 + 0.3 * Math.sin(t * 7) * Math.sin(t * 2.3) + 0.15 * Math.sin(t * 17));
      }
      level.current = v;
      hist.shift();
      hist.push(v);

      const g = c.getContext("2d")!;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      const gap = 3;
      const bw = (w - gap * (BARS - 1)) / BARS;
      g.fillStyle = getComputedStyle(c).color;
      hist.forEach((a, i) => {
        const bh = Math.max(3, a * h);
        g.globalAlpha = 0.35 + 0.65 * (i / BARS);
        g.fillRect(i * (bw + gap), (h - bh) / 2, bw, bh);
      });
    };
    raf = requestAnimationFrame(draw);

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((tr) => tr.stop());
      void ctx?.close();
      level.current = 0;
    };
  }, [level, simulate]);

  return <canvas ref={canvas} className="wave" aria-hidden />;
}
