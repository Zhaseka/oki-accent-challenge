// Покадровая «запись экрана» боевого демо для ролика.
// Часы страницы подменены (page.clock), CSS-анимации двигаются вручную: всё идёт ровно по 1/30 секунды,
// а каждый кадр — скриншот в двойном разрешении. Интерфейс и оценка настоящие; голос подставляется скриптом
// (фейковый SpeechRecognition). Камера в headless недоступна, поэтому зеркало в запись не попадает.
import { chromium } from "playwright";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";

const BASE = process.env.BASE ?? "https://oki-accent-challenge.vercel.app";
// LANG_UI=kk снимает казахскую версию сайта в отдельные папки.
const KK = process.env.LANG_UI === "kk";
const DIR = KK ? "-kk" : "";
const Q = KK ? "?lang=kk" : "";
const l = KK ? { l: "kk" } : {};
const UI = KK
  ? { start: "Бастау", next: "Келесі фраза", read: "Дауыстап оқу", done: "Дайын", make: "Жоспар құру", travel: "Саяхат", minutes: "Күніне 15 минут", save: "Жоспарды сақтау" }
  : { start: "Начать", next: "Следующая фраза", read: "Прочитать вслух", done: "Готово", make: "Составить план", travel: "Путешествия", minutes: "15 минут в день", save: "Сохранить план" };
const OUT = new URL(`../public/rec${DIR}/`, import.meta.url).pathname;
const SHOTS = new URL(`../public/shots${DIR}/`, import.meta.url).pathname;
mkdirSync(SHOTS, { recursive: true });

const ME = { name: KK ? "Әлия" : "Алия", words: "free wild rabbit barely rarely live a volley".split(" ") };
const FRIEND = { name: "Дана", words: "three wild rabbits very rarely leave the valley".split(" ") };
// Версия карточки в адресе: та же, что в приложении, иначе CDN отдаст старую картинку.
const CARD_V = 9;
const VW = 390;
const VH = 844;
const STEP = 1000 / 30;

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
};

const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=metal"] });
const meta = { viewport: { w: VW, h: VH }, takes: {} };

async function take(name, url, run) {
  const ctx = await browser.newContext({
    viewport: { width: VW, height: VH },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: "ru-RU",
    permissions: ["clipboard-read", "clipboard-write"],
  });
  await ctx.addInitScript(fakeSpeech);
  const page = await ctx.newPage();
  const t0 = new Date("2026-12-22T12:00:00Z").getTime();
  await page.clock.install({ time: t0 });
  // Голос кота в ролике накладывается при монтаже. В записи рот двигается под печать реплики, а не под звук.
  await page.route("**/voice/**", (r) => r.abort());
  await page.goto(url, { waitUntil: "load" });
  // Без паузы часы идут ещё и сами, и сайт видит вдвое более медленную речь.
  // Пока команда доходит до страницы, время может убежать вперёд: тогда пробуем с большим запасом.
  for (let gap = 300; ; gap *= 2) {
    try {
      await page.clock.pauseAt((await page.evaluate(() => Date.now())) + gap);
      break;
    } catch (e) {
      if (gap > 3000) throw e;
    }
  }
  await page.locator(".hero-cat.alive").waitFor();

  const dir = `${OUT}${name}/`;
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const frames = [];
  const events = [];
  let t = 0;

  // Держим кадр ms миллисекунд виртуального времени, снимая по кадру на каждую 1/30 секунды.
  const hold = async (ms) => {
    for (let i = 0; i < Math.round(ms / STEP); i++) {
      await page.clock.runFor(STEP);
      // CSS-анимации и переходы живут по реальным часам: ставим их на паузу и двигаем вручную на тот же шаг.
      await page.evaluate((dt) => {
        window.__seen ??= new WeakSet();
        for (const a of document.getAnimations()) {
          if (!window.__seen.has(a)) {
            window.__seen.add(a);
            a.pause();
            a.currentTime = 0;
            continue;
          }
          const t = Number(a.currentTime) + dt;
          if (t >= a.effect.getComputedTiming().endTime) a.finish();
          else a.currentTime = t;
        }
      }, STEP);
      const file = `${String(frames.length).padStart(4, "0")}.jpg`;
      await page.screenshot({ path: dir + file, type: "jpeg", quality: 86 });
      frames.push(`rec${DIR}/${name}/${file}`);
      t += STEP / 1000;
    }
  };
  // Промотать время без съёмки.
  const skip = async (ms) => {
    for (let left = ms; left > 0; left -= 100) await page.clock.runFor(Math.min(100, left));
  };
  const mark = async (label, sel) => {
    const b = sel ? await page.locator(sel).first().boundingBox() : null;
    events.push({ label, t: +t.toFixed(3), box: b });
  };
  // Плавная прокрутка своими шагами: встроенный smooth-scroll живёт в реальном времени.
  const scrollTo = async (sel, ms = 700) => {
    const [from, to] = await page.evaluate((s) => {
      const el = document.querySelector(s);
      return [scrollY, Math.min(el.getBoundingClientRect().top + scrollY - 96, document.documentElement.scrollHeight - innerHeight)];
    }, sel);
    const n = Math.round(ms / STEP);
    for (let i = 1; i <= n; i++) {
      const p = 1 - Math.pow(1 - i / n, 3);
      await page.evaluate((y) => scrollTo(0, y), from + (to - from) * p);
      await hold(STEP);
    }
  };

  await run({ page, hold, mark, scrollTo, skip });
  await ctx.close();
  meta.takes[name] = { fps: 30, frames, events };
  console.log(name, frames.length, "frames", events.map((e) => `${e.label}@${e.t.toFixed(2)}`).join(" "));
}

async function speak({ page, hold, mark }, words) {
  for (const w of words) {
    await page.evaluate((x) => window.__emit(x), w);
    // Обычный темп речи, около 2,5 слова в секунду: на другом темпе оценка беглости падает.
    await hold(400);
  }
  await mark("done-tap", ".game .btn3d.big");
  await page.locator(".game .btn3d.big").click();
}

/* ---------- Я ---------- */
// Обе стороны снимаются одновременно, поэтому ссылку подруги собираем заранее из ожидаемого балла
// (в озвучке звучит «пятьдесят») и после съёмки сверяем с настоящей.
const expected = Buffer.from(JSON.stringify({ v: 2, n: ME.name, s: 50, t: "mix", w: "th", ...l })).toString("base64url");
let code = "";
const meTake = take("me", `${BASE}/${Q}`, async (k) => {
  const { page, hold, mark, scrollTo } = k;
  await mark("hello");
  await hold(3700);
  await mark("record-tap", ".game .btn3d.big");
  await page.locator(".game .btn3d.big").click();
  await hold(500);
  await mark("speak");
  await speak(k, ME.words);
  await hold(900);
  await page.locator(".score").waitFor();
  await mark("result");
  await hold(2400);
  await mark("scroll-sounds");
  await scrollTo(".sounds");
  await hold(900);
  await mark("sound-row", ".sound");
  await hold(600);
  await mark("scroll-share");
  await scrollTo(".share", 800);
  await hold(700);
  await mark("name-tap", ".name input");
  await page.locator(".name input").click();
  for (const ch of ME.name) {
    await page.keyboard.type(ch);
    await hold(140);
  }
  await hold(1000);
  await mark("challenge-tap", ".share .btn3d.big");
  await page.locator(".share .btn3d.big").click();
  await hold(1800);
  await mark("end");
  code = (await page.locator(".share-card").getAttribute("src")).split("d=")[1];
  meta.me = { score: Number(await page.locator(".score b").textContent()), code };
});

/* ---------- Подруга ---------- */
const friendTake = take("friend", `${BASE}/c/${expected}`, async (k) => {
  const { page, hold, mark } = k;
  await hold(1800);
  await mark("record-tap", ".game .btn3d.big");
  await page.locator(".game .btn3d.big").click();
  await hold(400);
  await mark("speak");
  await speak(k, FRIEND.words);
  await hold(900);
  await page.locator(".score").waitFor();
  await mark("result");
  await hold(5700);
  await mark("end");
  meta.friend = { score: Number(await page.locator(".score b").textContent()) };
});

/* ---------- Тест уровня и план: в ролик идут только экраны с результатом и планом ---------- */
const TEST = ["free black cats live near a river", "which village were you leaving in last winter", "although the wether was very rough we fully enjoy the valley"];
const planTake = take("plan", `${BASE}/plan${Q}`, async (k) => {
  const { page, hold, mark, scrollTo, skip } = k;
  await page.getByText(UI.start, { exact: true }).click();
  for (const [i, line] of TEST.entries()) {
    await skip(300);
    await page.getByText(i ? UI.next : UI.read).click();
    await page.evaluate(() => (window.__words = []));
    for (const w of line.split(" ")) {
      await skip(440);
      await page.evaluate((x) => window.__emit(x), w);
    }
    await skip(200);
    await page.getByText(UI.done, { exact: true }).click();
    await skip(1800);
  }
  await page.locator(".band").waitFor();
  await mark("level");
  await hold(2600);
  meta.level = await page.locator(".band b").textContent();
  await page.getByText(UI.make).click();
  await skip(300);
  await page.getByText(UI.travel).click();
  await skip(300);
  await page.locator(".option").first().click();
  await skip(300);
  await page.getByText(UI.minutes).click();
  await skip(2300);
  await page.getByText(UI.save).waitFor();
  await mark("plan");
  await hold(1600);
  await scrollTo(".day, .path", 600);
  await hold(600);
  await mark("end");
});

await Promise.all([meTake, friendTake, planTake]);
if (code !== expected || meta.friend.score !== 82) throw new Error(`Баллы разошлись с озвучкой: я ${meta.me.score}, подруга ${meta.friend.score}`);

/* ---------- Карточки и схема рта для монтажа ---------- */
const ctx = await browser.newContext({ deviceScaleFactor: 2, viewport: { width: VW, height: VH } });
const page = await ctx.newPage();
const card = async (d, file) => writeFileSync(SHOTS + file, await (await page.request.get(`${BASE}/api/og?v=${CARD_V}&d=${d}`)).body());
await card(code, "card-me.png");
const friendCode = Buffer.from(JSON.stringify({ v: 2, n: FRIEND.name, s: meta.friend.score, t: "mix", ...l })).toString("base64url");
await card(friendCode, "card-friend.png");
await page.goto(`${BASE}/?demo=1${KK ? "&lang=kk" : ""}`, { waitUntil: "networkidle" });
await page.evaluate(() => (navigator.mediaDevices.getUserMedia = () => new Promise(() => {})));
await page.locator(".game .btn3d.big").click();
await page.locator(".sound").first().waitFor({ timeout: 10000 });
await page.locator(".sound").first().click();
await page.locator(".mirror-pane.target").screenshot({ path: SHOTS + "mirror-target.png" });
meta.mirror = {
  title: await page.locator(".mirror-head h3").textContent(),
  tip: await page.locator(".mirror .tip").textContent(),
  rules: (await page.locator(".mirror .rules li").allTextContents()).map((r) => r.replace(/^[○✓]\s*/, "")),
};

meta.names = { me: ME.name, friend: FRIEND.name };
meta.url = BASE.replace(/^https?:\/\//, "");
writeFileSync(new URL(`../src/rec${DIR}.json`, import.meta.url).pathname, JSON.stringify(meta, null, 2));
await browser.close();
console.log(JSON.stringify({ me: meta.me.score, friend: meta.friend.score }));
