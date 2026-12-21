import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { decodeChallenge } from "@/lib/challenge";
import { catSvg, moodFor, verdictFor } from "@/lib/cat";
import { SOUNDS } from "@/lib/sounds";

// Карточка результата: 1200×630 для превью ссылки, f=story даёт 1080×1920 для Stories.

const fontDir = join(process.cwd(), "assets/fonts");
const fonts = Promise.all(
  (["latin", "cyrillic"] as const).flatMap((subset) =>
    ([700, 800] as const).map(async (weight) => ({
      name: "Manrope",
      data: await readFile(join(fontDir, `manrope-${subset}-${weight}-normal.woff`)),
      weight,
      style: "normal" as const,
    })),
  ),
);

const C = { bg: "#fff6ea", ink: "#24190f", muted: "#7a6a58", orange: "#ff7a1a", good: "#1fae6b", mid: "#f2a516", bad: "#ff5a4f" };

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const data = decodeChallenge(params.get("d"));
  const story = params.get("f") === "story";
  const score = data?.s ?? 0;
  const name = data?.n ?? "Друг";
  const weak = data?.w ? SOUNDS[data.w] : null;
  const color = score >= 80 ? C.good : score >= 60 ? C.mid : C.bad;
  const cat = `data:image/svg+xml;base64,${Buffer.from(catSvg(moodFor(score))).toString("base64")}`;
  const s = story ? 1.55 : 1;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: C.bg,
          color: C.ink,
          fontFamily: "Manrope",
          padding: story ? "140px 90px" : "56px 72px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 * s, fontSize: 34 * s, fontWeight: 800 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={cat} width={70 * s} height={64 * s} alt="" />
          <span>oki</span>
          <span style={{ fontSize: 24 * s, color: C.muted, fontWeight: 700 }}>Accent Challenge</span>
        </div>

        <div style={{ display: "flex", flexDirection: story ? "column" : "row", alignItems: story ? "flex-start" : "center", gap: 48 * s }}>
          <div style={{ display: "flex", alignItems: "flex-end", color, lineHeight: 1 }}>
            <span style={{ fontSize: 240 * s, fontWeight: 800, letterSpacing: -8 }}>{score}</span>
            <span style={{ fontSize: 64 * s, fontWeight: 800, color: C.muted, marginBottom: 28 * s }}>/100</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 14 * s, maxWidth: story ? 900 : 560 }}>
            <span style={{ fontSize: 30 * s, color: C.muted, fontWeight: 700 }}>
              {name === "Друг" || name === "Oki" ? "Мой акцент в английском" : `${name} · акцент в английском`}
            </span>
            <span style={{ fontSize: 52 * s, fontWeight: 800, lineHeight: 1.1 }}>{verdictFor(score)}</span>
            {weak && (
              <span style={{ fontSize: 28 * s, color: C.muted, fontWeight: 700 }}>
                Слабый звук: /{weak.ipa}/ как в «{weak.example}»
              </span>
            )}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignSelf: "flex-start",
            background: C.ink,
            color: "#fff",
            borderRadius: 999,
            padding: `${20 * s}px ${36 * s}px`,
            fontSize: 34 * s,
            fontWeight: 800,
          }}
        >
          Побьёшь мой счёт? →
        </div>
      </div>
    ),
    {
      width: story ? 1080 : 1200,
      height: story ? 1920 : 630,
      fonts: await fonts,
      headers: { "Cache-Control": "public, max-age=31536000, immutable" },
    },
  );
}
