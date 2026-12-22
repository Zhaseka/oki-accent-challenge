import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { decodeChallenge, NO_NAME } from "@/lib/challenge";
import { translator } from "@/lib/i18n";
import { poseFor, verdictFor, type Pose } from "@/lib/rank";
import { SOUNDS } from "@/lib/sounds";
import { getTwister } from "@/lib/twisters";

// Карточка результата в стиле Oki: небо, кремовая карточка с баллом, звёздами и рангом,
// фраза с подсвеченными словами слабого звука и оранжевая объёмная кнопка.
// 1200×630 для превью ссылки, f=story даёт 1080×1920 для Stories.

const fontDir = join(process.cwd(), "assets/fonts");
const face = (file: string, name: string) => readFile(join(fontDir, file)).then((data) => ({ name, data, weight: 800 as const, style: "normal" as const }));
// Генератор карточек не разбирает кириллицу из файлов Inter и рисует её запасным тонким шрифтом,
// поэтому здесь близкий по рисунку Onest, одно жирное начертание для обоих алфавитов.
const fonts = Promise.all([
  face("onest-latin-800-normal.woff", "Onest"),
  face("onest-cyrillic-800-normal.woff", "OnestCyr"),
  // Казахские буквы: ә, ғ, қ, ң, ө, ұ, ү, һ.
  face("onest-cyrillic-ext-800-normal.woff", "OnestKaz"),
]);
const cats = Object.fromEntries(
  (["mic", "joy", "shy"] as Pose[]).map((p) => [
    p,
    readFile(join(process.cwd(), "assets/cats", `${p}.png`)).then((b) => `data:image/png;base64,${b.toString("base64")}`),
  ]),
) as Record<Pose, Promise<string>>;
// Ширина кота при высоте 1: позы разной формы.
const CAT_RATIO: Record<Pose, number> = { mic: 526 / 720, joy: 669 / 720, shy: 582 / 720 };
const F = { regular: "Onest, OnestCyr, OnestKaz", bold: "Onest, OnestCyr, OnestKaz", italic: "Onest, OnestCyr, OnestKaz" };

const C = {
  skyTop: "#1f6dcf",
  skyLow: "#bfe0fb",
  cream: "#fbf6ef",
  creamDeep: "#f2e8dc",
  ink: "#1f1a17",
  muted: "#6f655d",
  orange1: "#ff5300",
  orange2: "#ff7900",
  edge: "#af3900",
  bad: "#d23a12",
  gold: "#ffc23a",
  grass: "#6fc257",
};

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const data = decodeChallenge(params.get("d"));
  const story = params.get("f") === "story";
  const score = data?.s ?? 0;
  const t = translator(data?.l ?? "ru");
  const name = data?.n ?? NO_NAME;
  const weak = data?.w ? SOUNDS[data.w] : null;
  const twister = getTwister(data?.t);
  const pose = poseFor(score);
  const cat = await cats[pose];
  const catH = story ? 480 : 226;
  const who = name === NO_NAME || name === "Oki" ? t("Мой акцент") : t("Акцент {name}", { name });
  const stars = [36, 55, 83].map((x) => score >= x);
  const k = story ? 1.45 : 1;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          position: "relative",
          background: `linear-gradient(180deg, ${C.skyTop} 0%, ${C.skyLow} 100%)`,
          fontFamily: F.regular,
          color: C.ink,
          padding: story ? "120px 70px" : "40px 48px",
        }}
      >
        {/* холм */}
        <div
          style={{
            position: "absolute",
            left: -80,
            right: -80,
            bottom: story ? -260 : -170,
            height: story ? 420 : 260,
            borderRadius: "50%",
            background: C.grass,
          }}
        />
        <div style={{ display: "flex", alignItems: "center", gap: 12, color: "#fff", fontSize: 30 * k, fontWeight: 800 }}>
          <span style={{ fontFamily: F.bold }}>Oki</span>
          <span style={{ fontSize: 22 * k, fontWeight: 600, opacity: 0.9 }}>Accent Challenge</span>
        </div>

        <div style={{ display: "flex", flexDirection: story ? "column" : "row", gap: 28 * k, marginTop: story ? 80 : 26, flex: 1 }}>
          {/* балл */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              width: story ? "100%" : 430,
              background: C.cream,
              borderRadius: 36 * k,
              borderBottom: `${8 * k}px solid ${C.creamDeep}`,
              padding: `${24 * k}px ${20 * k}px`,
            }}
          >
            <span style={{ fontSize: 24 * k, fontWeight: 600, color: C.muted }}>{who}</span>
            <div style={{ display: "flex", alignItems: "baseline", color: C.orange1, lineHeight: 1, fontFamily: F.bold }}>
              <span style={{ fontSize: 170 * k, fontWeight: 800, letterSpacing: -8 * k }}>{score}</span>
              <span style={{ fontSize: 30 * k, fontWeight: 800, color: C.muted, marginLeft: 8 }}>/100</span>
            </div>
            <div style={{ display: "flex", gap: 8 * k, marginTop: 4 }}>
              {stars.map((on, i) => (
                <svg key={i} width={44 * k} height={44 * k} viewBox="0 0 24 24">
                  <path
                    d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3 6.1 20.6l1.3-6.6L2.5 9.4l6.6-.8z"
                    fill={on ? C.gold : C.creamDeep}
                    stroke={on ? "#d18a00" : C.creamDeep}
                    strokeWidth="1.2"
                    strokeLinejoin="round"
                  />
                </svg>
              ))}
            </div>
            <span style={{ fontSize: 28 * k, fontWeight: 800, fontFamily: F.italic, marginTop: 8 * k, textAlign: "center" }}>
              {t(verdictFor(score))}
            </span>
            {data?.avg && <span style={{ fontSize: 22 * k, fontWeight: 600, color: C.muted, marginTop: 6 * k }}>{t("среднее за 5 фраз")}</span>}
          </div>

          {/* фраза и вызов */}
          <div style={{ display: "flex", flexDirection: "column", flex: 1, gap: 18 * k }}>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                position: "relative",
                flex: 1,
                background: "#fff",
                borderRadius: 32 * k,
                padding: `${30 * k}px ${32 * k}px`,
              }}
            >
              <div style={{ display: "flex", flexWrap: "wrap", fontSize: 44 * k, fontWeight: 800, fontFamily: F.bold, lineHeight: 1.15, letterSpacing: -1 }}>
                {twister.words.map((w, i) => {
                  const hit = weak && w.sounds.includes(weak.key);
                  return (
                    <span
                      key={i}
                      style={{
                        marginRight: 13 * k,
                        color: hit ? C.bad : C.ink,
                        borderBottom: `${5 * k}px solid ${hit ? C.bad : "transparent"}`,
                      }}
                    >
                      {w.text}
                    </span>
                  );
                })}
              </div>
              <span style={{ fontSize: 22 * k, fontWeight: 600, color: C.muted, maxWidth: story ? 380 : 340 }}>
                {weak ? t("Слабый звук: /{ipa}/, как в «{word}»", { ipa: weak.ipa, word: weak.example }) : t("Прочитай вслух 5 фраз")}
              </span>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={cat}
                width={Math.round(catH * CAT_RATIO[pose])}
                height={catH}
                alt=""
                style={{ position: "absolute", right: 22 * k, bottom: 10 * k }}
              />
            </div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
              <div
                style={{
                  display: "flex",
                  flex: 1,
                  justifyContent: "center",
                  color: "#fff",
                  fontSize: 34 * k,
                  fontWeight: 800,
                  fontFamily: F.bold,
                  padding: `${20 * k}px ${28 * k}px`,
                  borderRadius: 24 * k,
                  background: `linear-gradient(${C.orange1}, ${C.orange2})`,
                  borderBottom: `${7 * k}px solid ${C.edge}`,
                }}
              >
                {t("Побьёшь мой счёт?")}
              </div>
            </div>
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
