// Снимает реальные экраны боевого демо для ролика.
// Интерфейс и оценка настоящие; голос подставляется скриптом (фейковый SpeechRecognition),
// чтобы прогоны были воспроизводимыми. Камера в headless недоступна, поэтому из зеркала берём только схему рта.
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";

const BASE = process.env.BASE ?? "https://oki-accent-challenge.vercel.app";
const OUT = new URL("../public/shots/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

const ME = { name: "Алия", words: "free while rabbit barely really live a volley".split(" ") };
const FRIEND = { name: "Дана", words: "tree wild rabbits very rarely leave the valley".split(" ") };

const fakeSpeech = () => {
  const mk = (t, fin) => {
    const r = [{ transcript: t, confidence: fin ? 0.9 : 0 }];
    r.isFinal = fin;
    return [r];
  };
  window.__words = [];
  class FakeSR {
    constructor() {
      window.__sr = this;
    }
    start() {}
    stop() {
      this.onresult?.({ resultIndex: 0, results: mk(window.__words.join(" "), true) });
      setTimeout(() => this.onend?.(), 50);
    }
  }
  window.__emit = (w) => {
    window.__words.push(w);
    window.__sr?.onresult?.({ resultIndex: 0, results: mk(window.__words.join(" "), false) });
  };
  window.SpeechRecognition = FakeSR;
  window.webkitSpeechRecognition = FakeSR;
  navigator.mediaDevices.getUserMedia = () => new Promise(() => {});
};

const meta = { viewport: { w: 390, h: 844 }, shots: {}, boxes: {} };

const browser = await chromium.launch();
const newPage = async () => {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    locale: "ru-RU",
    reducedMotion: "no-preference",
  });
  await ctx.addInitScript(fakeSpeech);
  return ctx.newPage();
};

const shot = async (page, name) => {
  await page.screenshot({ path: `${OUT}${name}.png` });
  meta.shots[name] = `shots/${name}.png`;
  console.log("shot", name);
};
const box = async (page, name, sel) => {
  const b = await page.locator(sel).first().boundingBox();
  meta.boxes[name] = b;
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function record(page, words, prefix) {
  await page.locator(".cta").click();
  await wait(300);
  await shot(page, `${prefix}-rec-0`);
  for (let i = 0; i < words.length; i++) {
    await page.evaluate((w) => window.__emit(w), words[i]);
    await wait(380);
    await shot(page, `${prefix}-rec-${i + 1}`);
  }
  await box(page, `${prefix}-stop`, ".cta.stop");
  await page.locator(".cta.stop").click();
  await wait(150);
  await shot(page, `${prefix}-analyzing`);
  await page.locator(".score-card").waitFor();
  await wait(1700);
}

/* ---------- я ---------- */
let page = await newPage();
await page.goto(BASE, { waitUntil: "networkidle" });
await wait(600);
await shot(page, "me-intro");
await box(page, "me-start", ".cta");
await record(page, ME.words, "me");
await shot(page, "me-result");
meta.me = { score: Number(await page.locator(".ring-num b").textContent()) };

await page.locator(".words-scored").scrollIntoViewIfNeeded();
await page.evaluate(() => document.querySelector(".words-scored").closest(".card").scrollIntoView({ block: "center" }));
await wait(300);
await shot(page, "me-words");

await page.evaluate(() => document.querySelector(".sounds").closest(".card").scrollIntoView({ block: "start" }));
await wait(300);
await shot(page, "me-sounds");
await box(page, "me-sound", ".sound");
meta.me.weak = await page.locator(".sound .ipa").first().textContent();
await page.locator(".sound").first().click();
await wait(500);
await page.locator(".mirror-pane.target").screenshot({ path: `${OUT}mirror-target.png` });
meta.mirror = {
  title: await page.locator(".mirror-head h3").textContent(),
  tip: await page.locator(".mirror .tip").textContent(),
  rules: await page.locator(".mirror .rules li").allTextContents(),
};
await page.locator(".icon-btn").click();

await page.locator(".name-field input").fill(ME.name);
await wait(900);
await page.evaluate(() => document.querySelector(".share").scrollIntoView({ block: "start" }));
await page.waitForFunction(() => {
  const img = document.querySelector(".og-preview");
  return img && img.complete && img.naturalWidth > 0 && img.src.includes("api/og");
});
await wait(400);
await shot(page, "me-share");
await box(page, "me-challenge", ".share .cta");
const code = (await page.locator(".og-preview").getAttribute("src")).split("d=")[1];
meta.me.code = code;
writeFileSync(`${OUT}card-me.png`, await (await page.request.get(`${BASE}/api/og?d=${code}`)).body());
await page.context().close();

/* ---------- подруга ---------- */
page = await newPage();
await page.goto(`${BASE}/c/${code}`, { waitUntil: "networkidle" });
await wait(600);
await shot(page, "friend-intro");
await box(page, "friend-start", ".cta");
await record(page, FRIEND.words, "friend");
await page.evaluate(() => window.scrollTo(0, 0));
await wait(200);
await shot(page, "friend-result");
meta.friend = { score: Number(await page.locator(".ring-num b").textContent()) };
await page.locator(".name-field input").fill(FRIEND.name);
await wait(900);
const fcode = (await page.locator(".og-preview").getAttribute("src")).split("d=")[1];
writeFileSync(`${OUT}card-friend.png`, await (await page.request.get(`${BASE}/api/og?d=${fcode}`)).body());

meta.names = { me: ME.name, friend: FRIEND.name };
meta.url = BASE.replace(/^https?:\/\//, "");
writeFileSync(new URL("../src/shots.json", import.meta.url).pathname, JSON.stringify(meta, null, 2));
await browser.close();
console.log(JSON.stringify({ me: meta.me, friend: meta.friend }));
