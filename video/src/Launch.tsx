import { Audio } from "@remotion/media";
import { loadFont } from "@remotion/google-fonts/Inter";
import type { CSSProperties, ReactNode } from "react";
import { AbsoluteFill, Easing, Img, interpolate, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { LiveCat } from "./LiveCat";
import recRu from "./rec.json";
import recKk from "./rec-kk.json";

declare const process: { env: { REMOTION_LANG?: string } };

// Язык ролика задаётся при сборке: REMOTION_LANG=kk даёт казахскую версию со своей записью сайта и озвучкой.
const KK = process.env.REMOTION_LANG === "kk";
const rec = KK ? recKk : recRu;
const SHOTS = KK ? "shots-kk" : "shots";
const VOICE = KK ? "vo/kk" : "vo";
const L = <T,>(ru: T, kk: T) => (KK ? kk : ru);

// Ролик в стиле сайта и Oki: небо с холмом, кремовые карточки, оранжевые объёмные кнопки, иллюстрированный кот.
// В телефоне живая запись экрана боевого демо; монтаж режет её по тайм-кодам касаний.

const { fontFamily } = loadFont("normal", { weights: ["600", "800"], subsets: ["latin", "cyrillic", "cyrillic-ext"] });
loadFont("italic", { weights: ["800"], subsets: ["latin", "cyrillic", "cyrillic-ext"] });

const C = {
  sky: "linear-gradient(180deg, #1f6dcf 0%, #4793e6 48%, #bfe0fb 100%)",
  orange: "linear-gradient(180deg, #ff5300, #ff7900)",
  orange1: "#ff5300",
  edge: "#af3900",
  paper: "#fbf6ef",
  paperDeep: "#f2e8dc",
  ink: "#1f1a17",
  muted: "#6f655d",
  bad: "#d23a12",
  good: "#1e8a55",
};
const FPS = 30;
const VW = rec.viewport.w;
const VH = rec.viewport.h;
const me = rec.me.score;
const friend = rec.friend.score;
const { me: meName, friend: friendName } = rec.names;

type Box = { x: number; y: number; width: number; height: number } | null;
type Ev = { label: string; t: number; box: Box };
type Zoom = { to: number; x: number; y: number };
type Take = "me" | "friend" | "plan";
type Seg = { take: Take; from: number; start: number; end: number; rate: number; caption: string; zoom?: Zoom; sfx?: string[] };

const len = (s: Seg) => Math.round(((s.end - s.start) / s.rate) * FPS);

const at = (take: Take, label: string) => rec.takes[take].events.find((e) => e.label === label)!.t;
const m = (label: string) => at("me", label);
const f = (label: string) => at("friend", label);
const p = (label: string) => at("plan", label);

// Сегменты записи по порядку. start/end — секунды исходника от событий записи, secs — длина в ролике под реплику.
const cut = (take: Seg["take"], start: number, end: number, secs: number, caption: string, zoom?: Zoom): Omit<Seg, "from"> => ({
  take,
  start,
  end,
  rate: (end - start) / secs,
  caption,
  zoom,
});
const raw = [
  cut("me", 0, m("record-tap") - 0.15, L(3.55, 4.05), L("Кот Оки зовёт заниматься", "Оки мысық сабаққа шақырады")),
  cut("me", m("record-tap") - 0.15, m("result"), L(3.1, 3.3), L("Читаю вслух, а кот слушает", "Мен оқимын, мысық тыңдайды"), { to: 1.14, x: 195, y: 360 }),
  cut("me", m("result"), m("scroll-sounds"), 2.8, L(`${me} из 100. Акцент слышно`, `100-ден ${me}. Акцент естіледі`), { to: 1.12, x: 195, y: 220 }),
  cut("me", m("scroll-sounds"), m("sound-row") + 0.2, 2.15, L("И видно, на каком звуке", "Қай дыбыста екені де көрінеді")),
  cut("me", m("sound-row") + 0.2, m("scroll-share"), 3.15, L("Камера показывает, как поставить рот", "Камера ауызды қалай қоюды көрсетеді")),
  cut("me", m("scroll-share"), m("end"), 3.2, L("Кидаю вызов подруге", "Құрбымды сынға шақырамын")),
];
const rawFriend = [
  cut("friend", 0.4, f("speak"), 1.6, L("И проходит прямо в браузере", "Бірден браузерде оқиды")),
  cut("friend", f("speak"), f("result"), 2, L("Читает ту же фразу", "Дәл сол фразаны оқиды"), { to: 1.14, x: 195, y: 360 }),
  cut("friend", f("result"), f("end"), L(5.7, 6.1), L(`${friend}. Ладно, реванш`, `${friend}. Жарайды, қайта жарысамыз`), { to: 1.08, x: 195, y: 260 }),
];
const rawPlan = [
  cut("plan", p("level") + L(0, 0.25), p("plan"), 1.75, L("Кот назовёт твой уровень", "Мысық деңгейіңді айтады")),
  cut("plan", p("plan") + L(0, 0.35), p("end"), 1.75, L("И соберёт план на каждый день", "Күнделікті жоспар да құрады")),
];

const T = L({ hook: 0, tension: 140, product: 277 }, { hook: 0, tension: 148, product: 289 });
// Когда звучит балл подруги и когда зачёркивается стрик.
const FRIEND_AT = L(72, 84);
const STRIKE_AT = L(50, 62);
const place = (list: Omit<Seg, "from">[], at: number) => {
  let from = at;
  return list.map((s) => {
    const seg = { ...s, from } as Seg;
    from += len(seg);
    return seg;
  });
};
const meSegs = place(raw, T.product);
const meEnd = meSegs.at(-1)!.from + len(meSegs.at(-1)!);
const CHAT = { from: meEnd, dur: 50 };
const friendSegs = place(rawFriend, CHAT.from + CHAT.dur);
const friendEnd = friendSegs.at(-1)!.from + len(friendSegs.at(-1)!);
const planSegs = place(rawPlan, friendEnd);
const planEnd = planSegs.at(-1)!.from + len(planSegs.at(-1)!);
const CTA = { from: planEnd, dur: 96 };
export const TOTAL = CTA.from + CTA.dur;

const MIRROR_SEG = meSegs[4];

// Озвучка ElevenLabs: рассказчица Marusya G и голос кота с сайта. Кадр начала и длина реплики в кадрах.
const VO: { file: string; from: number; dur: number }[] = [
  { file: "1-hook", from: T.hook + 2, dur: L(131, 143) },
  { file: "2-streak", from: T.tension + 4, dur: L(132, 136) },
  { file: "cat-hello", from: meSegs[0].from + 2, dur: L(103, 118) },
  { file: "3-read", from: meSegs[1].from + 3, dur: L(86, 94) },
  { file: "4-score", from: meSegs[2].from, dur: L(147, 128) },
  { file: "5-mirror", from: MIRROR_SEG.from + 2, dur: L(92, 90) },
  { file: "6-dare", from: meSegs[5].from, dur: L(96, 67) },
  { file: "7-friend", from: CHAT.from + 4, dur: L(96, 78) },
  { file: "cat-wow", from: friendSegs[2].from + 4, dur: L(66, 64) },
  { file: "8-rematch", from: friendSegs[2].from + 70, dur: L(99, 107) },
  { file: "10-plan", from: planSegs[0].from + 4, dur: L(92, 83) },
  { file: "9-cta", from: CTA.from + 14, dur: L(58, 56) },
];
const voiceAt = (f: number) => VO.some((v) => f >= v.from - 4 && f < v.from + v.dur);

const events = (take: Take) => rec.takes[take].events as Ev[];
// Касания попадают в ролик там, где их сегмент.
const taps = [...meSegs, ...friendSegs, ...planSegs].flatMap((s) =>
  events(s.take)
    .filter((e) => e.box && e.label.endsWith("tap") && e.t >= s.start && e.t < s.end)
    .map((e) => ({ frame: s.from + Math.round(((e.t - s.start) / s.rate) * FPS), box: e.box! })),
);

const ease = Easing.bezier(0.16, 1, 0.3, 1);
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

const useLayout = () => {
  const { width, height } = useVideoConfig();
  const vertical = height > width;
  const phoneH = vertical ? 1330 : 930;
  return { vertical, width, height, phoneH, phoneW: (phoneH * VW) / VH };
};

/* ---------- Типографика ---------- */

function Words({ text, at = 0, size, color = C.ink, align = "left" }: { text: string; at?: number; size: number; color?: string; align?: CSSProperties["textAlign"] }) {
  const frame = useCurrentFrame() - at;
  return (
    <div style={{ fontFamily, fontWeight: 800, fontSize: size, lineHeight: 1.06, letterSpacing: "-0.035em", color, textAlign: align, textWrap: "balance" }}>
      {text.split(" ").map((w, i) => (
        <span
          key={i}
          style={{
            display: "inline-block",
            marginRight: "0.24em",
            opacity: interpolate(frame - i * 2, [0, 5], [0, 1], clamp),
            translate: `0 ${interpolate(frame - i * 2, [0, 7], [0.45, 0], { ...clamp, easing: ease })}em`,
          }}
        >
          {w}
        </span>
      ))}
    </div>
  );
}

// Подпись в кремовой карточке: читается без звука, лента в основном смотрит в mute.
function CaptionBox({ text }: { text: string }) {
  const frame = useCurrentFrame();
  const { vertical } = useLayout();
  const pos: CSSProperties = vertical
    ? { left: 64, right: 64, top: 96 }
    : { left: 880, right: 120, top: "50%", translate: "0 -50%" };
  return (
    <div
      style={{
        position: "absolute",
        ...pos,
        background: C.paper,
        padding: vertical ? "28px 36px 32px" : "36px 44px 40px",
        borderRadius: 40,
        scale: interpolate(frame, [0, 6], [0.94, 1], { ...clamp, easing: ease }),
        opacity: interpolate(frame, [0, 3], [0, 1], clamp),
        boxShadow: `0 12px 0 ${C.paperDeep}, 0 40px 60px -30px rgba(110,30,0,.6)`,
      }}
    >
      <Words text={text} size={vertical ? 66 : 70} />
    </div>
  );
}

/* ---------- Телефон с живой записью ---------- */

function Phone({ children, zoom, segLen }: { children: ReactNode; zoom?: Zoom; segLen: number }) {
  const frame = useCurrentFrame();
  const { vertical, phoneW, phoneH, width, height } = useLayout();
  const bezel = 16;
  const left = vertical ? (width - phoneW) / 2 : 250;
  const top = vertical ? height - phoneH - 120 : (height - phoneH) / 2;
  const k = phoneW / VW;
  const z = zoom ? interpolate(frame, [4, Math.min(segLen - 4, 26)], [1, zoom.to], { ...clamp, easing: ease }) : 1;
  return (
    <div
      style={{
        position: "absolute",
        left: left - bezel,
        top: top - bezel,
        width: phoneW + bezel * 2,
        height: phoneH + bezel * 2,
        borderRadius: 74,
        background: "#0d0b09",
        padding: bezel,
        boxShadow: "0 50px 90px -40px rgba(40,5,0,.8)",
      }}
    >
      <div style={{ position: "relative", width: phoneW, height: phoneH, borderRadius: 60, overflow: "hidden", background: "#4793e6" }}>
        <AbsoluteFill style={{ scale: z, transformOrigin: zoom ? `${zoom.x * k}px ${zoom.y * k}px` : "center" }}>{children}</AbsoluteFill>
      </div>
    </div>
  );
}

// Покадровая запись экрана: кадр исходника = начало сегмента + прошедшее время × скорость.
function ScreenFrames({ take, start, rate }: { take: Take; start: number; rate: number }) {
  const frame = useCurrentFrame();
  const list = rec.takes[take].frames;
  const i = Math.min(list.length - 1, Math.max(0, Math.round((start + (frame / FPS) * rate) * rec.takes[take].fps)));
  return <Img src={staticFile(list[i])} style={{ width: "100%", height: "100%" }} />;
}

function Tap({ box }: { box: NonNullable<Box> }) {
  const frame = useCurrentFrame();
  const { phoneW } = useLayout();
  const k = phoneW / VW;
  const x = (box.x + box.width / 2) * k;
  const y = (box.y + box.height / 2) * k;
  const ring = interpolate(frame, [0, 16], [0, 1], { ...clamp, easing: ease });
  return (
    <>
      <div
        style={{
          position: "absolute",
          left: x - 34,
          top: y - 34,
          width: 68,
          height: 68,
          borderRadius: "50%",
          background: "rgba(255,255,255,.7)",
          scale: interpolate(frame, [-4, 0, 5, 12], [0.4, 1, 0.85, 0.6], clamp),
          opacity: interpolate(frame, [-4, 0, 10, 16], [0, 1, 1, 0], clamp),
        }}
      />
      <div
        style={{
          position: "absolute",
          left: x - 34,
          top: y - 34,
          width: 68,
          height: 68,
          borderRadius: "50%",
          border: "4px solid #fff",
          scale: 1 + ring * 1.9,
          opacity: 1 - ring,
        }}
      />
    </>
  );
}

function MirrorCallout() {
  const frame = useCurrentFrame();
  const { phoneW } = useLayout();
  const u = phoneW / 100;
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        background: C.paper,
        borderRadius: `${8 * u}px ${8 * u}px 0 0`,
        padding: `${6 * u}px ${6 * u}px ${9 * u}px`,
        translate: `0 ${interpolate(frame, [0, 10], [105, 0], { ...clamp, easing: ease })}%`,
        fontFamily,
        color: C.ink,
        display: "flex",
        flexDirection: "column",
        gap: 3 * u,
      }}
    >
      <div style={{ fontSize: 6.4 * u, fontWeight: 800, letterSpacing: "-0.02em" }}>{rec.mirror.title}</div>
      <div style={{ display: "flex", gap: 3 * u, alignItems: "center" }}>
        {/* Камеры в headless нет: место видео занимает кот, а не чужое лицо. */}
        <div style={{ position: "relative", flex: 1.3, aspectRatio: "4 / 3", background: C.sky, borderRadius: 4.5 * u, overflow: "hidden" }}>
          <Img src={staticFile("cat-mic.png")} style={{ position: "absolute", left: "14%", top: "7%", width: "72%" }} />
          <span style={{ position: "absolute", left: 3 * u, bottom: 2 * u, color: "#fff", fontSize: 3.6 * u, fontWeight: 800 }}>{L("Ты", "Сен")}</span>
        </div>
        <Img src={staticFile(`${SHOTS}/mirror-target.png`)} style={{ flex: 1, width: 0, minWidth: 0, borderRadius: 4.5 * u }} />
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: `${1 * u}px ${4 * u}px`, fontSize: 3.6 * u, fontWeight: 600 }}>
        {rec.mirror.rules.map((r, i) => {
          const ok = frame > 18 + i * 8;
          return (
            <span key={r} style={{ color: ok ? C.good : C.muted }}>
              {ok ? "✓" : "○"} {r}
            </span>
          );
        })}
      </div>
      <div style={{ fontSize: 4 * u, lineHeight: 1.4, fontWeight: 600 }}>{rec.mirror.tip}</div>
    </div>
  );
}

/* ---------- Сцены ---------- */

function WhipIn({ children, bg }: { children: ReactNode; bg: string }) {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill
      style={{
        background: bg,
        transform: `translateX(${interpolate(frame, [0, 9], [100, 0], { ...clamp, easing: ease })}%) skewX(${interpolate(frame, [0, 9], [-8, 0], clamp)}deg)`,
      }}
    >
      {children}
    </AbsoluteFill>
  );
}

// Небо с облаками и холмом, как на первом экране сайта.
function Sky({ children }: { children: ReactNode }) {
  const frame = useCurrentFrame();
  const { width, height, vertical } = useLayout();
  const cloud = (x: number, y: number, w: number, speed: number, opacity: number) => (
    <svg viewBox="0 0 200 110" style={{ position: "absolute", left: x * width + frame * speed, top: y * height, width: w, opacity }}>
      <g fill="#fff">
        <rect x="0" y="56" width="200" height="52" rx="26" />
        <circle cx="72" cy="48" r="44" />
        <circle cx="132" cy="62" r="34" />
      </g>
    </svg>
  );
  return (
    <AbsoluteFill style={{ background: C.sky, overflow: "hidden" }}>
      {cloud(-0.12, vertical ? 0.42 : 0.42, 340, 0.5, 0.85)}
      {cloud(0.8, vertical ? 0.24 : 0.16, 280, -0.4, 0.7)}
      {cloud(0.5, 0.04, 220, 0.3, 0.25)}
      <div
        style={{
          position: "absolute",
          left: "-12%",
          width: "124%",
          top: vertical ? "88%" : "82%",
          height: vertical ? 700 : 620,
          borderRadius: "50% 50% 0 0 / 100% 100% 0 0",
          background: "linear-gradient(#8fd46b, #5fb34a 45%)",
        }}
      />
      {children}
    </AbsoluteFill>
  );
}

// Кот-персонаж: впрыгивает снизу и дальше живёт сам.
function CatIn({ pose, at = 0, style }: { pose: "mic" | "joy" | "shy"; at?: number; style: CSSProperties & { height: number } }) {
  const frame = useCurrentFrame() - at;
  const { fps } = useVideoConfig();
  if (frame < 0) return null;
  const s = spring({ frame, fps, config: { damping: 11, stiffness: 150 } });
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        filter: "drop-shadow(0 24px 22px rgba(30,60,20,.3))",
        transform: `translateY(${(1 - s) * 420}px)`,
        opacity: Math.min(1, s * 4),
      }}
    >
      <LiveCat pose={pose} style={style} />
    </div>
  );
}

function Hook() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { vertical } = useLayout();
  const cardW = vertical ? 860 : 700;
  const s1 = spring({ frame: frame + 6, fps, config: { damping: 13, stiffness: 180 } });
  const s2 = spring({ frame: frame - FRIEND_AT, fps, config: { damping: 13, stiffness: 180 } });
  const shake = frame >= FRIEND_AT && frame < FRIEND_AT + 10 ? Math.sin(frame * 2.7) * 10 : 0;
  const card: CSSProperties = { position: "absolute", width: cardW, borderRadius: 40, boxShadow: "0 0 0 8px #fff, 0 50px 70px -30px rgba(10,40,90,.7)" };
  return (
    <AbsoluteFill style={{ translate: `${shake}px 0` }}>
      <Sky>
        <div style={{ position: "absolute", top: vertical ? 130 : 70, left: 70, right: 70 }}>
          <Words text={L(`У меня ${me}.`, `Менде ${me}.`)} at={-4} size={vertical ? 128 : 112} color="#fff" />
          <Words text={L(`У подруги ${friend}.`, `Құрбымда ${friend}.`)} at={FRIEND_AT} size={vertical ? 128 : 112} color="#ffd166" />
        </div>
        <Img
          src={staticFile(`${SHOTS}/card-me.png`)}
          style={{ ...card, left: vertical ? 50 : 120, top: vertical ? 490 : 390, rotate: "-4deg", scale: 0.6 + 0.4 * s1, opacity: Math.min(1, s1 * 2) }}
        />
        <Img
          src={staticFile(`${SHOTS}/card-friend.png`)}
          style={{ ...card, left: vertical ? 170 : 900, top: vertical ? 940 : 250, rotate: "3deg", scale: 0.6 + 0.4 * s2, opacity: Math.min(1, s2 * 2) }}
        />
        <CatIn pose="joy" at={FRIEND_AT + 8} style={vertical ? { left: 40, bottom: 60, height: 520 } : { right: 90, bottom: 40, height: 460 }} />
      </Sky>
    </AbsoluteFill>
  );
}

function Tension() {
  const frame = useCurrentFrame();
  const { vertical } = useLayout();
  const strike = interpolate(frame, [STRIKE_AT, STRIKE_AT + 10], [0, 1], { ...clamp, easing: ease });
  const size = vertical ? 108 : 130;
  return (
    <WhipIn bg={C.paper}>
      <div style={{ position: "absolute", left: vertical ? 80 : 130, top: vertical ? 300 : 210, width: vertical ? 920 : 1050 }}>
        <div style={{ position: "relative", display: "inline-block" }}>
          <Words text={L("Стрик 214 дней", "Стрик 214 күн")} size={size} />
          <div style={{ position: "absolute", left: -14, top: "50%", height: 18, borderRadius: 9, background: C.orange, width: `calc(${strike * 100}% + ${strike * 28}px)` }} />
        </div>
        <div style={{ marginTop: 50 }}>
          {frame >= STRIKE_AT + 12 && <Words text={L("а «three» до сих пор не выговариваю", "ал «three» сөзін әлі айта алмаймын")} at={STRIKE_AT + 12} size={vertical ? 92 : 92} color={C.orange1} />}
        </div>
      </div>
      <CatIn pose="shy" at={8} style={vertical ? { right: 90, bottom: 90, height: 860 } : { right: 90, bottom: 40, height: 800 }} />
    </WhipIn>
  );
}

function ChatScene() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { vertical, width } = useLayout();
  const s = spring({ frame: frame - 3, fps, config: { damping: 14 } });
  const w = vertical ? 900 : 700;
  return (
    <WhipIn bg="#4793e6">
      <Sky>
        <div style={{ position: "absolute", top: vertical ? 150 : 80, left: 70, right: 70 }}>
          <Words text={L("Она открывает ссылку", "Ол сілтемені ашады")} size={vertical ? 104 : 92} color="#fff" />
        </div>
        <div
          style={{
            position: "absolute",
            left: (width - w) / 2,
            top: vertical ? 560 : 270,
            width: w,
            background: "#fff",
            padding: 24,
            borderRadius: "52px 52px 52px 14px",
            boxShadow: "0 50px 80px -40px rgba(10,40,90,.8)",
            scale: 0.7 + 0.3 * s,
            opacity: s,
            transformOrigin: "left bottom",
            fontFamily,
          }}
        >
          <Img src={staticFile(`${SHOTS}/card-me.png`)} style={{ width: "100%", borderRadius: 32 }} />
          <div style={{ color: C.ink, fontSize: 44, fontWeight: 800, letterSpacing: "-0.02em", margin: "22px 10px 6px" }}>{L(`${meName}: ${me}/100. Побьёшь?`, `${meName}: ${me}/100. Асып түсесің бе?`)}</div>
          <div style={{ color: C.orange1, fontSize: 32, fontWeight: 600, margin: "0 10px 8px" }}>{rec.url}</div>
        </div>
        {vertical && <CatIn pose="mic" at={8} style={{ right: 110, bottom: 70, height: 560 }} />}
      </Sky>
    </WhipIn>
  );
}

function CtaScene() {
  const frame = useCurrentFrame();
  const { vertical } = useLayout();
  // Кнопка «проваливается», как на сайте.
  const press = interpolate(frame, [52, 56, 62], [0, 1, 0], clamp);
  return (
    <WhipIn bg="#4793e6">
      <Sky>
        <div style={{ position: "absolute", left: vertical ? 70 : 120, right: vertical ? 70 : 860, top: vertical ? 190 : 200, display: "flex", flexDirection: "column", gap: 40, fontFamily }}>
          <Words text={L("Побьёшь мой счёт?", "Менен асып түсесің бе?")} size={vertical ? 148 : 128} color="#fff" />
          <div style={{ opacity: interpolate(frame, [14, 24], [0, 1], clamp), display: "flex", flexDirection: "column", gap: 30 }}>
            <div
              style={{
                alignSelf: "flex-start",
                background: C.orange,
                color: "#fff",
                fontSize: vertical ? 48 : 44,
                fontWeight: 800,
                letterSpacing: "-0.02em",
                padding: "30px 46px",
                borderRadius: 36,
                borderBottom: `${14 - press * 10}px solid ${C.edge}`,
                marginTop: press * 10,
              }}
            >
              {rec.url}
            </div>
            <div style={{ color: "#fff", fontSize: vertical ? 42 : 38, fontWeight: 600 }}>{L("30 секунд. Без регистрации", "30 секунд. Тіркелусіз")}</div>
          </div>
        </div>
        <CatIn pose="mic" at={6} style={vertical ? { left: 190, bottom: 110, height: 960 } : { right: 130, bottom: 60, height: 860 }} />
      </Sky>
    </WhipIn>
  );
}

/* ---------- Звук ---------- */

const Sfx = ({ at, name, volume = 0.6 }: { at: number; name: string; volume?: number }) => (
  <Sequence from={at} durationInFrames={60} layout="none" name={`sfx ${name}`}>
    <Audio src={staticFile(`sfx/${name}.wav`)} volume={volume} />
  </Sequence>
);

/* ---------- Сборка ---------- */

export const Launch = () => {
  const allSegs = [...meSegs, ...friendSegs, ...planSegs];
  return (
    <AbsoluteFill style={{ background: C.orange, fontFamily }}>
      <Audio
        src={staticFile("vo/music.mp3")}
        volume={(f) => interpolate(f, [0, 6, TOTAL - 45, TOTAL], [0, 1, 1, 0], clamp) * (voiceAt(f) ? 0.16 : 0.5)}
      />
      {VO.map((v) => (
        <Sequence key={v.file} from={v.from} durationInFrames={v.dur + 6} layout="none" name={`голос ${v.file}`}>
          <Audio src={staticFile(`${VOICE}/${v.file}.mp3`)} volume={1} />
        </Sequence>
      ))}

      <Sequence from={T.hook} durationInFrames={T.tension - T.hook} name="Хук">
        <Hook />
      </Sequence>
      <Sfx at={2} name="vine-boom" volume={0.5} />
      <Sfx at={FRIEND_AT} name="vine-boom" volume={0.6} />

      <Sequence from={T.tension} durationInFrames={T.product - T.tension} name="Напряжение">
        <Tension />
      </Sequence>
      <Sfx at={T.tension} name="whip" volume={0.5} />
      <Sfx at={T.tension + STRIKE_AT} name="record-scratch" volume={0.4} />

      {allSegs.map((s, i) => (
        <Sequence key={i} from={s.from} durationInFrames={len(s)} name={`${s.take}: ${s.caption}`}>
          <AbsoluteFill style={{ background: C.orange }}>
            <Phone zoom={s.zoom} segLen={len(s)}>
              <ScreenFrames take={s.take} start={s.start} rate={s.rate} />
              {s === MIRROR_SEG && <MirrorCallout />}
              {taps
                .filter((t) => t.frame >= s.from && t.frame < s.from + len(s))
                .map((t, j) => (
                  <Sequence key={j} from={t.frame - s.from} layout="none">
                    <Tap box={t.box} />
                  </Sequence>
                ))}
            </Phone>
            <CaptionBox text={s.caption} />
          </AbsoluteFill>
        </Sequence>
      ))}
      <Sfx at={T.product} name="whip" volume={0.45} />
      {taps.map((t, i) => (
        <Sfx key={i} at={t.frame} name="mouse-click" volume={0.7} />
      ))}
      <Sfx at={meSegs[2].from + 6} name="ding" volume={0.35} />
      <Sfx at={MIRROR_SEG.from} name="switch" volume={0.5} />

      <Sequence from={CHAT.from} durationInFrames={CHAT.dur} name="Ссылка подруге">
        <ChatScene />
      </Sequence>
      <Sfx at={CHAT.from} name="whoosh" volume={0.6} />
      <Sfx at={CHAT.from + 4} name="snapchat-notification" volume={0.6} />
      <Sfx at={friendSegs[2].from + 6} name="ding" volume={0.45} />

      <Sequence from={CTA.from} durationInFrames={CTA.dur} name="Призыв">
        <CtaScene />
      </Sequence>
      <Sfx at={CTA.from} name="whip" volume={0.5} />
      <Sfx at={CTA.from + 8} name="vine-boom" volume={0.4} />
    </AbsoluteFill>
  );
};
