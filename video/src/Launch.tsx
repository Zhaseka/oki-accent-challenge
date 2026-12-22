import { Audio } from "@remotion/media";
import { loadFont } from "@remotion/google-fonts/Manrope";
import type { CSSProperties, ReactNode } from "react";
import {
  AbsoluteFill,
  Easing,
  Img,
  interpolate,
  Sequence,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import shots from "./shots.json";

const { fontFamily } = loadFont("normal", { weights: ["700", "800"], subsets: ["latin", "cyrillic"] });

const C = {
  bg: "#fff6ea",
  ink: "#24190f",
  muted: "#7a6a58",
  orange: "#ff7a1a",
  good: "#1fae6b",
  bad: "#ff5a4f",
};

/* ---------- Таймлайн (кадры при 30 fps) ---------- */
const T = {
  hook: [0, 78],
  tension: [78, 180],
  intro: [180, 252],
  rec: [252, 336],
  analyzing: [336, 366],
  result: [366, 456],
  words: [456, 531],
  mirror: [531, 630],
  share: [630, 744],
  chat: [744, 798],
  friendIntro: [798, 840],
  friendRec: [840, 885],
  friendResult: [885, 945],
  cta: [945, 1035],
} as const;
export const TOTAL = T.cta[1];

const VW = shots.viewport.w;
const VH = shots.viewport.h;
const me = shots.me.score;
const friend = shots.friend.score;
const { me: meName, friend: friendName } = shots.names;

type Box = { x: number; y: number; width: number; height: number };
const boxes = shots.boxes as Record<string, Box>;
const center = (b: Box) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });

const useLayout = () => {
  const { width, height } = useVideoConfig();
  const vertical = height > width;
  const phoneH = vertical ? 1380 : 940;
  return { vertical, width, height, phoneH, phoneW: (phoneH * VW) / VH };
};

const ease = Easing.bezier(0.22, 1, 0.36, 1);

/* ---------- Базовые элементы ---------- */

function Caption({ children, at = 0, size }: { children: string; at?: number; size?: number }) {
  // Субтитры появляются по словам: в ленте видео часто смотрят без звука.
  const frame = useCurrentFrame() - at;
  const { vertical } = useLayout();
  const words = children.split(" ");
  return (
    <div
      style={{
        fontFamily,
        fontWeight: 800,
        fontSize: size ?? (vertical ? 76 : 84),
        lineHeight: 1.08,
        letterSpacing: "-0.03em",
        color: C.ink,
        textWrap: "balance",
      }}
    >
      {words.map((w, i) => {
        const p = interpolate(frame - i * 3, [0, 8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
        return (
          <span key={i} style={{ display: "inline-block", opacity: p, transform: `translateY(${(1 - p) * 24}px)`, marginRight: "0.25em" }}>
            {w}
          </span>
        );
      })}
    </div>
  );
}

function CaptionSlot({ children }: { children: ReactNode }) {
  const { vertical } = useLayout();
  const style: CSSProperties = vertical
    ? { position: "absolute", top: 110, left: 70, right: 70, height: 300, display: "flex", alignItems: "flex-end" }
    : { position: "absolute", left: 860, right: 110, top: 0, bottom: 0, display: "flex", flexDirection: "column", justifyContent: "center", gap: 28 };
  return <div style={style}>{children}</div>;
}

function Phone({ children }: { children: ReactNode }) {
  const { vertical, phoneW, phoneH, width } = useLayout();
  const bezel = 18;
  const left = vertical ? (width - phoneW) / 2 : 250;
  const top = vertical ? 470 : 70;
  return (
    <div
      style={{
        position: "absolute",
        left: left - bezel,
        top: top - bezel,
        width: phoneW + bezel * 2,
        height: phoneH + bezel * 2,
        borderRadius: 78,
        background: "#1c140d",
        padding: bezel,
        boxShadow: "0 40px 90px -30px rgba(120,60,10,.45)",
      }}
    >
      <div style={{ position: "relative", width: phoneW, height: phoneH, borderRadius: 62, overflow: "hidden", background: C.bg }}>
        {children}
      </div>
    </div>
  );
}

type Zoom = { from: number; to: number; at: number; dur: number; x: number; y: number };

// Экран телефона: реальный скриншот, опциональный зум к точке (в CSS-пикселях вьюпорта 390×844).
function Screen({ src, zoom, children }: { src: string; zoom?: Zoom; children?: ReactNode }) {
  const frame = useCurrentFrame();
  const { phoneW } = useLayout();
  const k = phoneW / VW;
  let scale = 1;
  if (zoom) scale = interpolate(frame, [zoom.at, zoom.at + zoom.dur], [zoom.from, zoom.to], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
  return (
    <AbsoluteFill style={{ transformOrigin: zoom ? `${zoom.x * k}px ${zoom.y * k}px` : "center", transform: `scale(${scale})` }}>
      <Img src={staticFile(src)} style={{ width: "100%", height: "100%" }} />
      {children}
    </AbsoluteFill>
  );
}

function Tap({ box, at }: { box: Box; at: number }) {
  const frame = useCurrentFrame() - at;
  const { phoneW } = useLayout();
  const k = phoneW / VW;
  if (frame < -6 || frame > 22) return null;
  const c = center(box);
  const press = interpolate(frame, [-6, 0, 6], [0, 1, 0.85], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const ring = interpolate(frame, [0, 20], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
  return (
    <>
      <div
        style={{
          position: "absolute",
          left: c.x * k - 36,
          top: c.y * k - 36,
          width: 72,
          height: 72,
          borderRadius: "50%",
          background: "rgba(255,255,255,.65)",
          border: "3px solid rgba(36,25,15,.35)",
          transform: `scale(${press})`,
          opacity: frame > 12 ? 1 - (frame - 12) / 10 : 1,
        }}
      />
      <div
        style={{
          position: "absolute",
          left: c.x * k - 36,
          top: c.y * k - 36,
          width: 72,
          height: 72,
          borderRadius: "50%",
          border: "4px solid rgba(255,255,255,.9)",
          transform: `scale(${1 + ring * 1.8})`,
          opacity: frame >= 0 ? 1 - ring : 0,
        }}
      />
    </>
  );
}

function Pop({ children, at = 0, style }: { children: ReactNode; at?: number; style?: CSSProperties }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: frame - at, fps, config: { damping: 14, stiffness: 160 } });
  return <div style={{ ...style, opacity: Math.min(1, s * 1.5), transform: `${style?.transform ?? ""} scale(${0.6 + s * 0.4})` }}>{children}</div>;
}

const sfx = (name: string, at: number, volume = 0.7) => (
  <Sequence from={at} durationInFrames={45} layout="none">
    <Audio src={staticFile(`sfx/${name}.wav`)} volume={volume} />
  </Sequence>
);

const seq = (range: readonly [number, number], node: ReactNode, name?: string) => (
  <Sequence from={range[0]} durationInFrames={range[1] - range[0]} name={name}>
    {node}
  </Sequence>
);

/* ---------- Сцены ---------- */

function Hook() {
  const { vertical } = useLayout();
  const frame = useCurrentFrame();
  const cardW = vertical ? 880 : 700;
  const cardStyle: CSSProperties = { width: cardW, borderRadius: 28, boxShadow: "0 30px 70px -25px rgba(120,60,10,.5)", border: "2px solid #f0e3d2" };
  const shake = frame > 34 && frame < 44 ? Math.sin(frame * 3) * 6 : 0;
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", transform: `translateX(${shake}px)` }}>
      <div style={{ position: "absolute", top: vertical ? 150 : 90, left: 0, right: 0, textAlign: "center", padding: "0 60px" }}>
        <Caption size={vertical ? 92 : 96}>{`Мой акцент: ${me}. Подруги: ${friend}.`}</Caption>
      </div>
      <div style={{ position: "relative", width: cardW, height: vertical ? 1000 : 560, marginTop: vertical ? 260 : 170 }}>
        <Pop at={4} style={{ position: "absolute", left: vertical ? -30 : -390, top: 0, transform: "rotate(-5deg)" }}>
          <Img src={staticFile("shots/card-me.png")} style={cardStyle} />
        </Pop>
        <Pop at={34} style={{ position: "absolute", left: vertical ? 30 : 390, top: vertical ? 470 : 110, transform: "rotate(4deg)" }}>
          <Img src={staticFile("shots/card-friend.png")} style={cardStyle} />
        </Pop>
      </div>
    </AbsoluteFill>
  );
}

function Tension() {
  const frame = useCurrentFrame();
  const { vertical } = useLayout();
  const strike = interpolate(frame, [22, 36], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
  const second = frame >= 44;
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", padding: vertical ? 80 : 160, textAlign: "center" }}>
      {!second ? (
        <div style={{ position: "relative", display: "inline-block" }}>
          <Caption size={vertical ? 120 : 130}>Стрик 214 дней</Caption>
          <div style={{ position: "absolute", left: 0, top: "52%", height: 14, borderRadius: 7, background: C.bad, width: `${strike * 100}%` }} />
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 40, alignItems: "center" }}>
          <Caption at={44} size={vertical ? 96 : 104}>А говоришь ли ты по-английски?</Caption>
          <div style={{ fontFamily, fontWeight: 700, fontSize: vertical ? 52 : 50, color: C.muted, opacity: interpolate(frame, [70, 82], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }}>
            Проверь за 30 секунд
          </div>
        </div>
      )}
    </AbsoluteFill>
  );
}

function RecFrames({ prefix, dur }: { prefix: "me" | "friend"; dur: number }) {
  const frame = useCurrentFrame();
  const i = Math.min(8, Math.floor(interpolate(frame, [0, dur * 0.85], [0, 8.99], { extrapolateRight: "clamp" })));
  return <Screen src={`shots/${prefix}-rec-${i}.png`} />;
}

function MirrorCallout() {
  const frame = useCurrentFrame();
  const { vertical, phoneW } = useLayout();
  const p = interpolate(frame, [18, 34], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        transform: `translateY(${(1 - p) * 110}%)`,
        background: "#fff",
        borderRadius: "48px 48px 0 0",
        boxShadow: "0 -20px 50px -20px rgba(120,60,10,.35)",
        padding: `${phoneW * 0.07}px ${phoneW * 0.07}px ${phoneW * 0.1}px`,
        display: "flex",
        flexDirection: "column",
        gap: phoneW * 0.035,
        fontFamily,
      }}
    >
      <div style={{ fontSize: phoneW * 0.034, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: "#c4560a" }}>Камера-зеркало</div>
      <div style={{ fontSize: phoneW * 0.07, fontWeight: 800, color: C.ink }}>{shots.mirror.title}</div>
      <Img src={staticFile("shots/mirror-target.png")} style={{ width: "92%", alignSelf: "center", borderRadius: 24, margin: "-4% 0" }} />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
        {shots.mirror.rules.map((r, i) => {
          const ok = frame > 46 + i * 9;
          return (
            <span
              key={r}
              style={{
                fontSize: phoneW * 0.036,
                fontWeight: 700,
                padding: "8px 16px",
                borderRadius: 999,
                background: ok ? "#dcf5e8" : "#f6ede2",
                color: ok ? "#13744a" : C.muted,
              }}
            >
              {r.replace(/^[○✓]\s*/, ok ? "✓ " : "○ ")}
            </span>
          );
        })}
      </div>
      <div style={{ fontSize: phoneW * 0.042, lineHeight: 1.4, color: C.ink, fontWeight: 700 }}>{shots.mirror.tip}</div>
      {!vertical && null}
    </div>
  );
}

function ChatBubble() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { phoneW } = useLayout();
  const s = spring({ frame: frame - 4, fps, config: { damping: 15 } });
  return (
    <AbsoluteFill style={{ background: "#efe6da", padding: phoneW * 0.06, justifyContent: "center", fontFamily }}>
      <div style={{ fontSize: phoneW * 0.036, color: C.muted, fontWeight: 700, textAlign: "center", marginBottom: 24 }}>{meName}</div>
      <div
        style={{
          alignSelf: "flex-start",
          maxWidth: "88%",
          background: "#fff",
          borderRadius: "32px 32px 32px 8px",
          padding: 18,
          transform: `scale(${0.7 + 0.3 * s})`,
          transformOrigin: "left bottom",
          opacity: s,
          boxShadow: "0 10px 30px -15px rgba(0,0,0,.25)",
        }}
      >
        <Img src={staticFile("shots/card-me.png")} style={{ width: "100%", borderRadius: 18 }} />
        <div style={{ fontSize: phoneW * 0.045, fontWeight: 800, color: C.ink, margin: "16px 6px 4px" }}>{`Мой акцент: ${me}/100. Побьёшь?`}</div>
        <div style={{ fontSize: phoneW * 0.034, fontWeight: 700, color: "#2a7de1", margin: "0 6px 6px" }}>{shots.url}</div>
      </div>
    </AbsoluteFill>
  );
}

function CTA() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { vertical } = useLayout();
  const s = spring({ frame, fps, config: { damping: 12 } });
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 36, textAlign: "center", fontFamily, padding: 80 }}>
      <Img src={staticFile("cat.svg")} style={{ width: vertical ? 300 : 240, transform: `scale(${s}) rotate(${(1 - s) * -20}deg)` }} />
      <div style={{ fontSize: vertical ? 120 : 110, fontWeight: 800, letterSpacing: "-0.04em", color: C.ink }}>Побьёшь мой счёт?</div>
      <div style={{ fontSize: vertical ? 50 : 46, fontWeight: 700, color: C.muted, opacity: interpolate(frame, [14, 26], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }}>
        Oki Accent Challenge · 30 секунд, без регистрации
      </div>
      <div
        style={{
          marginTop: 10,
          background: C.orange,
          color: "#fff",
          fontSize: vertical ? 46 : 48,
          fontWeight: 800,
          padding: "26px 48px",
          whiteSpace: "nowrap",
          borderRadius: 999,
          opacity: interpolate(frame, [22, 32], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
        }}
      >
        {shots.url}
      </div>
    </AbsoluteFill>
  );
}

/* ---------- Сборка ---------- */

export const Launch = () => {
  const frame = useCurrentFrame();
  const { vertical } = useLayout();
  const inPhone = frame >= T.intro[0] && frame < T.cta[0];
  const phoneIn = spring({ frame: frame - T.intro[0], fps: 30, config: { damping: 16 } });
  const L = (r: readonly [number, number]) => r[1] - r[0];

  const captions: [readonly [number, number], string][] = [
    [T.intro, "Читаешь скороговорку вслух"],
    [T.rec, "30 секунд. Без регистрации"],
    [T.analyzing, "30 секунд. Без регистрации"],
    [T.result, `${me}/100. Слышно каждый звук`],
    [T.words, "Видно, где именно акцент"],
    [T.mirror, "Звук находит ошибку. Камера учит, как исправить"],
    [T.share, "Результат превращается в вызов"],
    [T.chat, "Друг получает ссылку"],
    [T.friendIntro, "Играет прямо в браузере"],
    [T.friendRec, "Играет прямо в браузере"],
    [T.friendResult, `${friendName}: ${friend}. Ответный вызов уже летит`],
  ];

  return (
    <AbsoluteFill style={{ background: `radial-gradient(120% 80% at 50% 0%, #fff 0%, ${C.bg} 55%, #ffe8cf 100%)`, fontFamily }}>
      <Audio src={staticFile("sfx/beat.wav")} volume={(f) => interpolate(f, [0, 15, TOTAL - 30, TOTAL], [0, 0.45, 0.45, 0], { extrapolateRight: "clamp" })} />

      {seq(T.hook, <Hook />, "Хук")}
      {sfx("boom", 4, 0.9)}
      {sfx("boom", 34, 0.9)}

      {seq(T.tension, <Tension />, "Напряжение")}
      {sfx("whoosh", T.tension[0] + 22, 0.6)}
      {sfx("whoosh", T.tension[0] + 44, 0.5)}

      {inPhone && (
        <div style={{ position: "absolute", inset: 0, opacity: Math.min(1, phoneIn * 1.4), transform: `translateY(${(1 - phoneIn) * 120}px)` }}>
          <Phone>
            {seq(T.intro, <Screen src="shots/me-intro.png"><Tap box={boxes["me-start"]} at={56} /></Screen>)}
            {seq(T.rec, <RecFrames prefix="me" dur={L(T.rec)} />)}
            {seq(T.analyzing, <Screen src="shots/me-analyzing.png" />)}
            {seq(T.result, <Screen src="shots/me-result.png" zoom={{ from: 1, to: 1.55, at: 8, dur: 40, x: 195, y: 150 }} />)}
            {seq(T.words, <Screen src="shots/me-words.png" zoom={{ from: 1.05, to: 1.5, at: 0, dur: 50, x: 195, y: 420 }} />)}
            {seq(
              T.mirror,
              <Screen src="shots/me-sounds.png">
                <Tap box={boxes["me-sound"]} at={10} />
                <MirrorCallout />
              </Screen>,
            )}
            {seq(
              T.share,
              <Screen src="shots/me-share.png" zoom={{ from: 1, to: 1.12, at: 0, dur: 90, x: 195, y: 300 }}>
                <Tap box={boxes["me-challenge"]} at={72} />
              </Screen>,
            )}
            {seq(T.chat, <ChatBubble />)}
            {seq(T.friendIntro, <Screen src="shots/friend-intro.png"><Tap box={boxes["friend-start"]} at={30} /></Screen>)}
            {seq(T.friendRec, <RecFrames prefix="friend" dur={L(T.friendRec)} />)}
            {seq(T.friendResult, <Screen src="shots/friend-result.png" zoom={{ from: 1, to: 1.35, at: 6, dur: 30, x: 195, y: 90 }} />)}
          </Phone>
          {captions.map(([r, text], i) => (
            <Sequence key={i} from={r[0]} durationInFrames={r[1] - r[0]} layout="none">
              <CaptionSlot>
                <Caption at={i > 0 && captions[i - 1][1] === text ? -30 : 0} size={vertical ? 74 : 80}>
                  {text}
                </Caption>
              </CaptionSlot>
            </Sequence>
          ))}
        </div>
      )}

      {sfx("tap", T.intro[0] + 56)}
      {sfx("ding", T.result[0] + 10, 0.5)}
      {sfx("tap", T.mirror[0] + 10)}
      {sfx("whoosh", T.mirror[0] + 18, 0.4)}
      {sfx("tap", T.share[0] + 72)}
      {sfx("whoosh", T.share[0] + 78, 0.6)}
      {sfx("tick", T.chat[0] + 4, 0.8)}
      {sfx("tap", T.friendIntro[0] + 30)}
      {sfx("ding", T.friendResult[0] + 6, 0.7)}

      {seq(T.cta, <CTA />, "CTA")}
      {sfx("boom", T.cta[0], 0.6)}
    </AbsoluteFill>
  );
};
