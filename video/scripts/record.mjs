// Покадровая «запись экрана» боевого демо для ролика.
// Часы страницы подменены (page.clock), CSS-анимации двигаются вручную: всё идёт ровно по 1/30 секунды,
// а каждый кадр — скриншот в двойном разрешении. Интерфейс и оценка настоящие; голос подставляется скриптом
// (фейковый SpeechRecognition), вместо камеры — рисованная Алия из face.mjs.
import { chromium } from "playwright";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fakeCamera } from "./face.mjs";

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

// Пять фраз раунда. У Алии типичные ошибки, у Даны всё чисто, но с разной уверенностью распознавания.
const ME = {
  name: KK ? "Әлия" : "Алия",
  lines: [
    "free wild rabbit barely rarely live a volley",
    "witch willage was you leaving in lost vinter",
    "a black cut slipped free wicks with a vet",
    "v wheel sank ever friendly driver",
    "fife wary very lines rest wiz there relatives",
  ],
  sure: [0.9, 0.9, 0.9, 0.9, 0.9],
};
const FRIEND = {
  name: "Дана",
  lines: [
    "three wild rabbits very rarely leave the valley",
    "which village were you living in last winter",
    "the black cat slept three weeks with the vet",
    "we will thank every friendly driver",
    "five very weary lions rest with their relatives",
  ],
  sure: [0.85, 0.95, 0.9, 0.8, 1],
};
// Версия карточки в адресе: та же, что в приложении, иначе CDN отдаст старую картинку.
const CARD_V = 10;
const VW = 390;
const VH = 844;
const STEP = 1000 / 30;

const fakeSpeech = () => {
  const mk = (t, fin) => {
    const r = [{ transcript: t, confidence: fin ? (window.__sure ?? 0.9) : 0 }];
    r.isFinal = fin;
    return [r];
  };
  window.__words = [];
  class FakeSR {
    constructor() {
      window.__sr = this;
    }
    start() {
      window.__words = [];
      setTimeout(() => this.onaudiostart?.(), 60);
    }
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

async function take(name, url, run, camera = false) {
  const ctx = await browser.newContext({
    viewport: { width: VW, height: VH },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: "ru-RU",
    permissions: ["clipboard-read", "clipboard-write"],
    userAgent: "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Mobile Safari/537.36",
  });
  await ctx.addInitScript(fakeSpeech);
  if (camera) await ctx.addInitScript(fakeCamera);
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
  // Модель лица грузится по-настоящему, а часы стоят: подталкиваем их, пока чек-лист не появится.
  if (camera) {
    for (let i = 0; !(await page.locator(".rules li.ok").count()); i++) {
      if (i > 200) throw new Error("Модель не нашла лицо");
      await page.evaluate((x) => window.__draw(x, 0.1), i / 30);
      await page.clock.runFor(100);
      await page.waitForTimeout(100);
    }
  }

  const dir = `${OUT}${name}/`;
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const frames = [];
  const events = [];
  let t = 0;

  // Держим кадр ms миллисекунд виртуального времени, снимая по кадру на каждую 1/30 секунды.
  // speed > 1 — ускоренная съёмка: между кадрами проходит в speed раз больше времени.
  let mouth = () => 0.03;
  let real = 0;
  const hold = async (ms, speed = 1) => {
    const step = STEP * speed;
    for (let i = 0; i < Math.round(ms / step); i++) {
      real += step / 1000;
      if (camera) {
        await page.evaluate(([x, o]) => window.__draw(x, o), [real, mouth(real)]);
        await page.waitForTimeout(45);
      }
      await page.clock.runFor(step);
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
      }, step);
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
  const scrollTo = async (sel, ms = 700, gap = 96) => {
    const [from, to] = await page.evaluate(([s, gap]) => {
      const el = document.querySelector(s);
      return [scrollY, Math.min(el.getBoundingClientRect().top + scrollY - gap, document.documentElement.scrollHeight - innerHeight)];
    }, [sel, gap]);
    const n = Math.round(ms / STEP);
    for (let i = 1; i <= n; i++) {
      const p = 1 - Math.pow(1 - i / n, 3);
      await page.evaluate((y) => scrollTo(0, y), from + (to - from) * p);
      await hold(STEP);
    }
  };

  await run({ page, hold, mark, scrollTo, skip, talk: (f) => (mouth = f), now: () => real });
  await ctx.close();
  meta.takes[name] = { fps: 30, frames, events };
  console.log(name, frames.length, "frames", events.map((e) => `${e.label}@${e.t.toFixed(2)}`).join(" "));
}

const BIG = ".game .btn3d.big";

// Раунд: первая фраза в обычном темпе, остальные ускоренно.
async function round({ page, hold, mark }, who, slow) {
  for (const [i, line] of who.lines.entries()) {
    const speed = i < slow ? 1 : 6;
    if (i === slow) await mark("fast");
    if (i < slow || i === 0) await mark("record-tap", BIG);
    await page.evaluate((x) => (window.__sure = x), who.sure[i]);
    await page.locator(BIG).click();
    await hold(400, speed);
    if (!i) await mark("speak");
    for (const w of line.split(" ")) {
      await page.evaluate((x) => window.__emit(x), w);
      // Обычный темп речи, около 2,5 слова в секунду: на другом темпе оценка беглости падает.
      await hold(400, speed);
    }
    if (i < slow) await mark("done-tap", BIG);
    await page.locator(BIG).click();
    if (i < who.lines.length - 1) await hold(i < slow ? 1100 : 1200, speed);
  }
  while (!(await page.locator(".score").count())) await hold(STEP);
  await mark("result");
}

/* ---------- Я ---------- */
// Обе стороны снимаются одновременно, поэтому ссылку подруги собираем заранее из ожидаемого балла
// (в озвучке звучит «пятьдесят») и после съёмки сверяем с настоящей.
const expected = Buffer.from(JSON.stringify({ v: 3, n: ME.name, s: 50, t: "mix", w: "th", ...l })).toString("base64url");
let code = "";
const meTake = async () =>
  take("me", `${BASE}/${Q}`, async (k) => {
    const { page, hold, mark, scrollTo } = k;
    await mark("hello");
    await hold(3700);
    await round(k, ME, 1);
    await hold(2200);
    await mark("scroll-mean");
    await scrollTo(".takes li:nth-child(4)", 600, 330);
    await hold(1100);
    await mark("scroll-sounds");
    await scrollTo(".sounds", 600);
    await hold(1100);
    await mark("scroll-share");
    await scrollTo(".share", 700);
    await hold(400);
    await mark("name-tap", ".name input");
    await page.locator(".name input").click();
    for (const ch of ME.name) {
      await page.keyboard.type(ch);
      await hold(140);
    }
    await hold(1000);
    await mark("challenge-tap", ".share .btn3d.big");
    await page.locator(".share .btn3d.big").click();
    await hold(1500);
    await mark("end");
    code = (await page.locator(".share-card").getAttribute("src")).split("d=")[1];
    meta.me = { score: Number(await page.locator(".score b").textContent()), code };
  });

/* ---------- Подруга ---------- */
const friendTake = async () =>
  take("friend", `${BASE}/c/${expected}`, async (k) => {
    const { page, hold, mark } = k;
    await hold(1800);
    await round(k, FRIEND, 0);
    await hold(5700);
    await mark("end");
    meta.friend = { score: Number(await page.locator(".score b").textContent()) };
  });

/* ---------- Тренировка звука: первая попытка с ошибкой, вторая чистая ---------- */
const trainTake = async () =>
  take(
    "train",
    `${BASE}/train${Q}`,
    async (k) => {
      const { page, hold, mark, scrollTo, talk, now } = k;
      const btn = ".trainer .btn3d.big";
      const attempt = async (n, word, open) => {
        await mark(`try${n}-tap`, btn);
        await page.locator(btn).first().click();
        await hold(760);
        await mark(`speak${n}`);
        for (const [w, size] of [["say", 0.3], [word, open], ["again", 0.4]]) {
          const from = now();
          talk((x) => size * Math.sin(Math.min(1, (x - from) / 0.36) * Math.PI) ** 0.6 || 0.03);
          await page.evaluate((x) => window.__emit(x), w);
          await hold(360);
        }
        talk(() => 0.03);
        while ((await page.locator(".feedback").count()) === 0 || (await page.locator(`${btn}[disabled], ${btn}.live`).count())) await hold(STEP);
        await mark(`verdict${n}`);
      };
      await mark("open");
      await hold(700);
      await scrollTo(".trainer .mirror-grid", 500, 60);
      await hold(300);
      await attempt(1, "free", 0.12);
      await scrollTo(".trainer .feedback", 450, 300);
      await hold(1500);
      await mark("back");
      await scrollTo(".trainer .mirror-grid", 400, 60);
      await hold(150);
      await attempt(2, "three", 0.3);
      await scrollTo(".trainer .feedback", 450, 300);
      await hold(2200);
      await mark("end");
      meta.train = (await page.locator(".feedback ol li").allTextContents()).map(Number);
      console.log((await page.locator(".feedback").innerText()).replace(/\n+/g, " | "));
    },
    true,
  );

/* ---------- Тест уровня и план: в ролик идут только экраны с результатом и планом ---------- */
const TEST = ["free black cats live near a river", "which village were you leaving in last winter", "although the wether was very rough we fully enjoy the valley"];
const planTake = async () => take("plan", `${BASE}/plan${Q}`, async (k) => {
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

// ONLY=train переснимает только нужные дубли, остальные берутся из прошлой записи.
const only = process.env.ONLY?.split(",");
const jobs = { me: meTake, friend: friendTake, plan: planTake, train: trainTake };
const recFile = new URL(`../src/rec${DIR}.json`, import.meta.url).pathname;
if (only) {
  const old = JSON.parse(readFileSync(recFile, "utf8"));
  Object.assign(meta, { ...old, takes: { ...old.takes } });
  code = old.me.code;
}
await Promise.all(Object.entries(jobs).filter(([k]) => !only || only.includes(k)).map(([, f]) => f()));
if (code !== expected) console.log(Buffer.from(code, "base64url").toString());
if (code !== expected || meta.friend.score !== 82) throw new Error(`Баллы разошлись с озвучкой: я ${meta.me.score}, подруга ${meta.friend.score}`);

/* ---------- Карточки для монтажа ---------- */
const ctx = await browser.newContext({ deviceScaleFactor: 2, viewport: { width: VW, height: VH } });
const page = await ctx.newPage();
const card = async (d, file) => writeFileSync(SHOTS + file, await (await page.request.get(`${BASE}/api/og?v=${CARD_V}&d=${d}`)).body());
await card(code, "card-me.png");
const friendCode = Buffer.from(JSON.stringify({ v: 3, n: FRIEND.name, s: meta.friend.score, t: "mix", ...l })).toString("base64url");
await card(friendCode, "card-friend.png");
meta.names = { me: ME.name, friend: FRIEND.name };
meta.url = BASE.replace(/^https?:\/\//, "");
writeFileSync(recFile, JSON.stringify(meta, null, 2));
await browser.close();
console.log(JSON.stringify({ me: meta.me.score, friend: meta.friend.score }));
