import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { decodeChallenge } from "@/lib/challenge";
import { catSvg, moodFor, verdictFor } from "@/lib/cat";
import { SOUNDS } from "@/lib/sounds";
import { getTwister } from "@/lib/twisters";

// Карточка результата в стиле сайта: балл на красном поле и бумажное окно с той же фразой,
// где отмечены слова со слабым звуком. 1200×630 для превью ссылки, f=story даёт 1080×1920 для Stories.

const fontDir = join(process.cwd(), "assets/fonts");
const fonts = Promise.all(
  (["latin", "cyrillic"] as const).flatMap((subset) =>
    ([600, 800] as const).map(async (weight) => ({
      name: "Onest",
      data: await readFile(join(fontDir, `onest-${subset}-${weight}-normal.woff`)),
      weight,
      style: "normal" as const,
    })),
  ),
);

const C = { field: "#cc3a12", paper: "#f3eddf", ink: "#141210", soft: "#fff1ea", on: "#fff7ee", bad: "#b82d08", muted: "#8a8073" };

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const data = decodeChallenge(params.get("d"));
  const story = params.get("f") === "story";
  const score = data?.s ?? 0;
  const name = data?.n ?? "Друг";
  const weak = data?.w ? SOUNDS[data.w] : null;
  const twister = getTwister(data?.t);
  const cat = `data:image/svg+xml;base64,${Buffer.from(catSvg(moodFor(score))).toString("base64")}`;
  const who = name === "Друг" || name === "Oki" ? "Мой акцент" : `Акцент ${name}`;
  const k = story ? 1.5 : 1;

  const words = (
    <div style={{ display: "flex", flexWrap: "wrap", fontSize: 46 * k, fontWeight: 800, lineHeight: 1.12, letterSpacing: -1.2 }}>
      {twister.words.map((w, i) => {
        const hit = weak && w.sounds.includes(weak.key);
        return (
          <span
            key={i}
            style={{
              color: hit ? C.bad : C.ink,
              marginRight: 14 * k,
              borderBottom: hit ? `${5 * k}px solid ${C.bad}` : `${5 * k}px solid transparent`,
            }}
          >
            {w.text}
          </span>
        );
      })}
    </div>
  );

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: story ? "column" : "row",
          background: C.field,
          color: C.on,
          fontFamily: "Onest",
          padding: story ? "110px 80px" : "52px 56px",
          gap: story ? 60 : 48,
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: story ? "100%" : 430 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 * k, fontSize: 30 * k, fontWeight: 800 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={cat} width={52 * k} height={47 * k} alt="" />
            <span>oki</span>
            <span style={{ fontSize: 22 * k, fontWeight: 600, color: C.soft, marginLeft: 6 }}>Accent Challenge</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", marginTop: story ? 80 : 0 }}>
            <span style={{ fontSize: 28 * k, fontWeight: 600, color: C.soft }}>{who} в английском</span>
            <div style={{ display: "flex", alignItems: "flex-end", lineHeight: 0.8, marginTop: 10 }}>
              <span style={{ fontSize: 250 * k, fontWeight: 800, letterSpacing: -14 * k }}>{score}</span>
              <span style={{ fontSize: 46 * k, fontWeight: 600, color: C.soft, marginLeft: 8, marginBottom: 22 * k }}>/100</span>
            </div>
            <span style={{ fontSize: 38 * k, fontWeight: 800, marginTop: 22 * k, letterSpacing: -0.8 }}>{verdictFor(score)}</span>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", flex: 1, gap: 26 * k }}>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              flex: 1,
              background: C.paper,
              color: C.ink,
              padding: `${40 * k}px ${40 * k}px ${30 * k}px`,
            }}
          >
            {words}
            <span style={{ fontSize: 22 * k, fontWeight: 600, color: C.muted }}>
              {weak ? `Слабый звук: /${weak.ipa}/, как в «${weak.example}»` : "Прочитай вслух за 30 секунд"}
            </span>
          </div>
          <div
            style={{
              display: "flex",
              alignSelf: story ? "stretch" : "flex-end",
              justifyContent: "center",
              background: C.ink,
              color: C.paper,
              fontSize: 32 * k,
              fontWeight: 800,
              padding: `${20 * k}px ${40 * k}px`,
            }}
          >
            Побьёшь мой счёт?
          </div>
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
