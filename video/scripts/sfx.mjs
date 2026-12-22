// Синтезирует звуки для ролика в WAV: без сторонних сэмплов и лицензий.
import { mkdirSync, writeFileSync } from "node:fs";

const SR = 44100;
const OUT = new URL("../public/sfx/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

function wav(name, samples) {
  const data = Buffer.alloc(samples.length * 2);
  let peak = 0;
  for (const s of samples) peak = Math.max(peak, Math.abs(s));
  const k = peak > 0.98 ? 0.98 / peak : 1;
  samples.forEach((s, i) => data.writeInt16LE(Math.round(s * k * 32767), i * 2));
  const h = Buffer.alloc(44);
  h.write("RIFF", 0);
  h.writeUInt32LE(36 + data.length, 4);
  h.write("WAVEfmt ", 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(SR, 24);
  h.writeUInt32LE(SR * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write("data", 36);
  h.writeUInt32LE(data.length, 40);
  writeFileSync(`${OUT}${name}.wav`, Buffer.concat([h, data]));
  console.log(name, (samples.length / SR).toFixed(2) + "s");
}

const buf = (sec) => new Float32Array(Math.round(sec * SR));
let seed = 7;
const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;

// Тап: короткий щелчок с тональным призвуком.
{
  const b = buf(0.08);
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    b[i] = (Math.sin(2 * Math.PI * 1800 * t) * 0.6 + noise() * 0.4) * Math.exp(-t * 90);
  }
  wav("tap", b);
}

// Вжух: шум с плывущим фильтром.
{
  const b = buf(0.45);
  let lp = 0;
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    const p = t / 0.45;
    const a = 0.02 + 0.25 * Math.sin(Math.PI * p);
    lp += a * (noise() - lp);
    b[i] = lp * Math.sin(Math.PI * p) * 1.6;
  }
  wav("whoosh", b);
}

// Дзынь: два синуса с затуханием.
{
  const b = buf(0.9);
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    b[i] = (Math.sin(2 * Math.PI * 1318.5 * t) + 0.6 * Math.sin(2 * Math.PI * 1975.5 * t) + 0.3 * Math.sin(2 * Math.PI * 2637 * t)) * Math.exp(-t * 5) * 0.4;
  }
  wav("ding", b);
}

// Удар для хука: низкий «бум» с щелчком.
{
  const b = buf(0.6);
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    const f = 140 * Math.exp(-t * 18) + 45;
    b[i] = Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 6) + noise() * Math.exp(-t * 120) * 0.3;
  }
  wav("boom", b);
}

// Тик для счётчика.
{
  const b = buf(0.03);
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    b[i] = Math.sin(2 * Math.PI * 3200 * t) * Math.exp(-t * 200) * 0.5;
  }
  wav("tick", b);
}

// Бит: 110 BPM, бочка, хэт, бас и мягкий аккорд. Длина 40 секунд.
{
  const bpm = 110;
  const beat = 60 / bpm;
  const len = 40;
  const b = buf(len);
  const chords = [
    [220, 261.63, 329.63],
    [174.61, 220, 261.63],
    [196, 246.94, 293.66],
    [164.81, 207.65, 246.94],
  ];
  const bassNotes = [110, 87.31, 98, 82.41];
  let lp = 0;
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    const pos = t / beat;
    const inBeat = (pos % 1) * beat;
    const bar = Math.floor(pos / 4) % 4;
    // бочка на каждую долю
    const kf = 120 * Math.exp(-inBeat * 30) + 40;
    let s = Math.sin(2 * Math.PI * kf * inBeat) * Math.exp(-inBeat * 9) * 0.9;
    // хэт на слабые восьмые
    const half = ((pos * 2) % 1) * (beat / 2);
    if (Math.floor(pos * 2) % 2 === 1) s += noise() * Math.exp(-half * 60) * 0.12;
    // бас восьмыми
    const bf = bassNotes[bar];
    s += Math.sign(Math.sin(2 * Math.PI * bf * t)) * 0.08 * Math.exp(-half * 4);
    // аккорд-пэд
    let pad = 0;
    for (const f of chords[bar]) pad += Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(2 * Math.PI * f * 2 * t);
    lp += 0.05 * (pad - lp);
    s += lp * 0.05;
    // плавные вход и выход
    const env = Math.min(1, t / 0.5) * Math.min(1, (len - t) / 2);
    b[i] = s * env * 0.6;
  }
  wav("beat", b);
}
