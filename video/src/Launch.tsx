import { Audio } from "@remotion/media";
import { loadFont } from "@remotion/google-fonts/Onest";
import type { CSSProperties, ReactNode } from "react";
import { AbsoluteFill, Easing, Img, interpolate, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import rec from "./rec.json";

// Ролик в стиле сайта: красно-оранжевое поле, бумага, чернила, шрифт Onest.
// В телефоне живая запись экрана боевого демо; монтаж режет её по тайм-кодам касаний.

const { fontFamily } = loadFont("normal", { weights: ["600", "800"], subsets: ["latin", "cyrillic"] });

const C = { field: "#cc3a12", paper: "#f3eddf", ink: "#141210", soft: "#fff1ea", bad: "#b82d08", good: "#1d7a4b" };
const FPS = 30;
const VW = rec.viewport.w;
const VH = rec.viewport.h;
const me = rec.me.score;
const friend = rec.friend.score;
const { me: meName, friend: friendName } = rec.names;

type Box = { x: number; y: number; width: number; height: number } | null;
type Ev = { label: string; t: number; box: Box };
type Zoom = { to: number; x: number; y: number };
type Seg = { take: "me" | "friend"; from: number; start: number; end: number; rate: number; caption: string; zoom?: Zoom; sfx?: string[] };

const len = (s: Seg) => Math.round(((s.end - s.start) / s.rate) * FPS);

// Сегменты записи по порядку. start/end — секунды исходника, from — кадр ролика.
const raw: Omit<Seg, "from">[] = [
  { take: "me", start: 0.5, end: 2.2, rate: 1, caption: "Читаю скороговорку вслух" },
  { take: "me", start: 2.2, end: 5.8, rate: 1.6, caption: "30 секунд, без регистрации", zoom: { to: 1.22, x: 195, y: 170 } },
  { take: "me", start: 5.8, end: 8.2, rate: 0.85, caption: `${me} из 100. Акцент слышно`, zoom: { to: 1.55, x: 120, y: 330 } },
  { take: "me", start: 8.2, end: 10.0, rate: 0.85, caption: "И видно, на каком звуке" },
  { take: "me", start: 10.0, end: 10.35, rate: 0.11, caption: "Камера показывает, как поставить рот" },
  { take: "me", start: 10.4, end: 15.2, rate: 1.5, caption: "Кидаю вызов подруге" },
];
const rawFriend: Omit<Seg, "from">[] = [
  { take: "friend", start: 0.6, end: 2.2, rate: 1, caption: "И проходит прямо в браузере" },
  { take: "friend", start: 2.2, end: 5.8, rate: 1.6, caption: "Читает ту же фразу", zoom: { to: 1.2, x: 195, y: 170 } },
  { take: "friend", start: 5.8, end: 8.57, rate: 0.8, caption: `${friend}. Ладно, реванш`, zoom: { to: 1.45, x: 150, y: 300 } },
];

const T = { hook: 0, tension: 153, product: 288 };
const place = (list: Omit<Seg, "from">[], at: number) => {
  let f = at;
  return list.map((s) => {
    const seg = { ...s, from: f } as Seg;
    f += len(seg);
    return seg;
  });
};
const meSegs = place(raw, T.product);
const meEnd = meSegs.at(-1)!.from + len(meSegs.at(-1)!);
const CHAT = { from: meEnd, dur: 50 };
const friendSegs = place(rawFriend, CHAT.from + CHAT.dur);
const friendEnd = friendSegs.at(-1)!.from + len(friendSegs.at(-1)!);
const CTA = { from: friendEnd, dur: 96 };
export const TOTAL = CTA.from + CTA.dur;

const MIRROR_SEG = meSegs[4];

// Озвучка ElevenLabs (голос Marusya G): кадр начала и длина каждой реплики в кадрах.
const VO: { file: string; from: number; dur: number }[] = [
  { file: "1-hook", from: T.hook + 2, dur: 147 },
  { file: "2-streak", from: T.tension + 4, dur: 132 },
  { file: "3-read", from: meSegs[0].from, dur: 118 },
  { file: "4-score", from: meSegs[2].from - 6, dur: 147 },
  { file: "5-mirror", from: MIRROR_SEG.from + 2, dur: 92 },
  { file: "6-dare", from: meSegs[5].from, dur: 96 },
  { file: "7-friend", from: CHAT.from + 4, dur: 96 },
  { file: "8-rematch", from: friendSegs[2].from - 30, dur: 137 },
  { file: "9-cta", from: CTA.from + 14, dur: 58 },
];
const voiceAt = (f: number) => VO.some((v) => f >= v.from - 4 && f < v.from + v.dur);

const events = (take: "me" | "friend") => rec.takes[take].events as Ev[];
// Касания попадают в ролик там, где их сегмент.
const taps = [...meSegs, ...friendSegs].flatMap((s) =>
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
    <div style={{ fontFamily, fontWeight: 800, fontSize: size, lineHeight: 1.02, letterSpacing: "-0.04em", color, textAlign: align, textWrap: "balance" }}>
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

// Подпись в бумажной плашке: читается без звука, лента в основном смотрит в mute.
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
        padding: vertical ? "26px 32px 30px" : "34px 40px 38px",
        scale: interpolate(frame, [0, 6], [0.94, 1], { ...clamp, easing: ease }),
        opacity: interpolate(frame, [0, 3], [0, 1], clamp),
        boxShadow: "0 30px 50px -30px rgba(60,10,0,.7)",
      }}
    >
      <Words text={text} size={vertical ? 70 : 74} />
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
      <div style={{ position: "relative", width: phoneW, height: phoneH, borderRadius: 60, overflow: "hidden", background: C.field }}>
        <AbsoluteFill style={{ scale: z, transformOrigin: zoom ? `${zoom.x * k}px ${zoom.y * k}px` : "center" }}>{children}</AbsoluteFill>
      </div>
    </div>
  );
}

// Покадровая запись экрана: кадр исходника = начало сегмента + прошедшее время × скорость.
function ScreenFrames({ take, start, rate }: { take: "me" | "friend"; start: number; rate: number }) {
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
        <div style={{ flex: 1.3, aspectRatio: "4 / 3", background: C.ink, display: "flex", alignItems: "flex-end", padding: 2 * u }}>
          <span style={{ color: C.paper, fontSize: 3.2 * u, fontWeight: 600 }}>Ты</span>
        </div>
        <Img src={staticFile("shots/mirror-target.png")} style={{ flex: 1, width: 0, minWidth: 0 }} />
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: `${1 * u}px ${4 * u}px`, fontSize: 3.6 * u, fontWeight: 600 }}>
        {rec.mirror.rules.map((r, i) => {
          const ok = frame > 18 + i * 8;
          return (
            <span key={r} style={{ color: ok ? C.good : "#5b5248" }}>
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

function Hook() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { vertical } = useLayout();
  const cardW = vertical ? 900 : 760;
  const s1 = spring({ frame: frame - 2, fps, config: { damping: 13, stiffness: 180 } });
  const s2 = spring({ frame: frame - 76, fps, config: { damping: 13, stiffness: 180 } });
  const shake = frame >= 76 && frame < 86 ? Math.sin(frame * 2.7) * 10 : 0;
  const card: CSSProperties = { position: "absolute", width: cardW, boxShadow: "0 40px 70px -30px rgba(0,0,0,.8)" };
  return (
    <AbsoluteFill style={{ background: C.ink, translate: `${shake}px 0` }}>
      <div style={{ position: "absolute", top: vertical ? 150 : 80, left: 70, right: 70 }}>
        <Words text={`У меня ${me}.`} size={vertical ? 120 : 110} color={C.paper} />
        <Words text={`У подруги ${friend}.`} at={76} size={vertical ? 120 : 110} color="#ff8a5c" />
      </div>
      <Img
        src={staticFile("shots/card-me.png")}
        style={{ ...card, left: vertical ? 40 : 160, top: vertical ? 620 : 400, rotate: "-4deg", scale: 0.6 + 0.4 * s1, opacity: Math.min(1, s1 * 2) }}
      />
      <Img
        src={staticFile("shots/card-friend.png")}
        style={{ ...card, left: vertical ? 140 : 1000, top: vertical ? 1120 : 300, rotate: "3deg", scale: 0.6 + 0.4 * s2, opacity: Math.min(1, s2 * 2) }}
      />
    </AbsoluteFill>
  );
}

function Tension() {
  const frame = useCurrentFrame();
  const { vertical } = useLayout();
  const strike = interpolate(frame, [50, 60], [0, 1], { ...clamp, easing: ease });
  return (
    <WhipIn bg={C.paper}>
      <AbsoluteFill style={{ justifyContent: "center", padding: vertical ? 80 : 180, gap: 50 }}>
        <div style={{ position: "relative", alignSelf: "flex-start" }}>
          <Words text="Стрик 214 дней" size={vertical ? 130 : 140} />
          <div style={{ position: "absolute", left: -10, top: "50%", height: 16, background: C.bad, width: `calc(${strike * 100}% + 20px)` }} />
        </div>
        {frame >= 62 && <Words text="а «three» до сих пор не выговариваю" at={62} size={vertical ? 92 : 96} color={C.bad} />}
      </AbsoluteFill>
    </WhipIn>
  );
}

function ChatScene() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { vertical, width } = useLayout();
  const s = spring({ frame: frame - 3, fps, config: { damping: 14 } });
  const w = vertical ? 860 : 720;
  return (
    <WhipIn bg={C.ink}>
      <div style={{ position: "absolute", top: vertical ? 120 : 90, left: 70, right: 70 }}>
        <Words text="Она открывает ссылку" size={vertical ? 96 : 90} color={C.paper} />
      </div>
      <div
        style={{
          position: "absolute",
          left: (width - w) / 2,
          top: vertical ? 560 : 300,
          width: w,
          background: "#26211c",
          padding: 22,
          borderRadius: "40px 40px 40px 10px",
          scale: 0.7 + 0.3 * s,
          opacity: s,
          transformOrigin: "left bottom",
          fontFamily,
        }}
      >
        <Img src={staticFile("shots/card-me.png")} style={{ width: "100%", borderRadius: 24 }} />
        <div style={{ color: C.paper, fontSize: 40, fontWeight: 800, margin: "20px 8px 6px" }}>{`${meName}: ${me}/100. Побьёшь?`}</div>
        <div style={{ color: "#ff8a5c", fontSize: 32, fontWeight: 600, margin: "0 8px 6px" }}>{rec.url}</div>
      </div>
    </WhipIn>
  );
}

function CtaScene() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { vertical } = useLayout();
  const s = spring({ frame, fps, config: { damping: 12 } });
  return (
    <WhipIn bg={C.field}>
      <AbsoluteFill style={{ justifyContent: "center", padding: vertical ? 80 : 160, gap: 44, fontFamily }}>
        <Img src={staticFile("cat.svg")} style={{ width: vertical ? 220 : 180, scale: s, rotate: `${(1 - s) * -25}deg` }} />
        <Words text="Побьёшь мой счёт?" size={vertical ? 140 : 130} color={C.soft} />
        <div style={{ display: "flex", flexDirection: vertical ? "column" : "row", gap: 24, alignItems: "flex-start", opacity: interpolate(frame, [16, 26], [0, 1], clamp) }}>
          <div style={{ background: C.ink, color: C.paper, fontSize: vertical ? 50 : 44, fontWeight: 800, padding: "26px 44px", clipPath: "polygon(22px 0,100% 0,100% calc(100% - 22px),calc(100% - 22px) 100%,0 100%,0 22px)" }}>
            {rec.url}
          </div>
          <div style={{ color: C.soft, fontSize: vertical ? 40 : 36, fontWeight: 600, alignSelf: vertical ? "flex-start" : "center" }}>30 секунд. Без регистрации</div>
        </div>
      </AbsoluteFill>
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
  const allSegs = [...meSegs, ...friendSegs];
  return (
    <AbsoluteFill style={{ background: C.field, fontFamily }}>
      <Audio
        src={staticFile("sfx/beat.wav")}
        volume={(f) => interpolate(f, [0, 10, TOTAL - 40, TOTAL], [0, 1, 1, 0], clamp) * (voiceAt(f) ? 0.12 : 0.3)}
      />
      {VO.map((v) => (
        <Sequence key={v.file} from={v.from} durationInFrames={v.dur + 6} layout="none" name={`голос ${v.file}`}>
          <Audio src={staticFile(`vo/${v.file}.mp3`)} volume={1} />
        </Sequence>
      ))}

      <Sequence from={T.hook} durationInFrames={T.tension - T.hook} name="Хук">
        <Hook />
      </Sequence>
      <Sfx at={2} name="vine-boom" volume={0.5} />
      <Sfx at={76} name="vine-boom" volume={0.6} />

      <Sequence from={T.tension} durationInFrames={T.product - T.tension} name="Напряжение">
        <Tension />
      </Sequence>
      <Sfx at={T.tension} name="whip" volume={0.5} />
      <Sfx at={T.tension + 50} name="record-scratch" volume={0.4} />

      {allSegs.map((s, i) => (
        <Sequence key={i} from={s.from} durationInFrames={len(s)} name={`${s.take}: ${s.caption}`}>
          <AbsoluteFill style={{ background: C.field }}>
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
