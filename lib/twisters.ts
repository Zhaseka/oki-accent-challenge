import type { SoundKey } from "./sounds";

export type TwisterWord = { text: string; sounds: SoundKey[] };
export type Twister = { id: string; group: string; words: TwisterWord[] };

// Компактная запись: «слово:звук.звук». Звуки размечены руками, по ним считаются слабые места.
const parse = (line: string): TwisterWord[] =>
  line.split(" ").map((token) => {
    const [text, sounds] = token.split(":");
    return { text, sounds: (sounds ? sounds.split(".") : []) as SoundKey[] };
  });

export const GROUPS = [
  { id: "mix", label: "Микс" },
  { id: "th", label: "th" },
  { id: "rl", label: "r / l" },
  { id: "wv", label: "w / v" },
  { id: "ship", label: "ee / i" },
  { id: "ae", label: "æ" },
  { id: "life", label: "Жизнь" },
];

// Id живут в ссылках-вызовах, поэтому первые пять менять нельзя.
const LINES: [id: string, group: string, line: string][] = [
  ["mix", "mix", "Three:th.r.ee wild:w.l rabbits:r.ae.ih very:v.r.ee rarely:r.l.ee leave:l.ee.v the:th valley.:v.ae.l"],
  ["mix2", "mix", "Which:w.ih village:v.ih.l were:w.r you:- living:l.ih.v in:ih last:l.ae winter?:w.ih.r"],
  ["mix3", "mix", "The:th black:l.ae cat:ae slept:l three:th.r.ee weeks:w.ee with:w.ih.th the:th vet.:v"],
  ["mix4", "mix", "We:w.ee will:w.ih.l thank:th.ae every:v.r.ee friendly:r.l.ee driver.:r.v"],
  ["mix5", "mix", "Five:v very:v.r.ee weary:w.r.ee lions:l rest:r with:w.ih.th their:th.r relatives.:r.l.ih.v"],

  ["th", "th", "Three:th.r.ee thin:th.ih thieves:th.ee.v thought:th a thousand:th thoughts.:th"],
  ["th2", "th", "I think:th.ih this:th.ih weather:w.th.r is:ih better:r than:th.ae that.:th.ae"],
  ["th3", "th", "My mother:th.r and:ae father:th.r breathe:r.ee.th through:th.r their:th.r teeth.:ee.th"],
  ["th4", "th", "On Thursday:th my brother:r.th.r threw:th.r three:th.r.ee things.:th.ih"],
  ["th5", "th", "Both:th of:v them:th thank:th.ae the:th author:th.r for:r the:th truth.:r.th"],

  ["rl", "rl", "Red:r lorry,:l.r.ee yellow:l lorry,:l.r.ee really:r.ee.l rolling:r.l.ih right.:r"],
  ["rl2", "rl", "Larry:l.ae.r rarely:r.l.ee reads:r.ee really:r.ee.l long:l letters.:l.r"],
  ["rl3", "rl", "Please:l.ee pull:l the:th little:l.ih red:r ladder:l.ae.r right:r here.:r"],
  ["rl4", "rl", "The:th royal:r.l family:ae.l.ee travels:r.ae.v.l by railway.:r.l.w"],
  ["rl5", "rl", "Really:r.ee.l reliable:r.l lorries:l.r.ee rarely:r.l.ee reach:r.ee the:th rural:r.l road.:r"],

  ["wv", "wv", "Very:v.r.ee well,:w.l Victor,:v.ih we:w.ee will:w.ih.l win:w.ih the:th vote.:v"],
  ["wv2", "wv", "Why:w was:w Vera:v.ee.r waving:w.v.ih at:ae the:th white:w van?:v.ae"],
  ["wv3", "wv", "We:w.ee never:v.r visit:v.ih the:th west:w village:v.ih.l without:w.ih.th wine.:w"],
  ["wv4", "wv", "One:w of:v us was:w very:v.r.ee worried:w.r.ee about the:th view.:v"],
  ["wv5", "wv", "When:w will:w.ih.l William:w.ih.l revise:r.v seven:v words:w.r of:v vocabulary?:v.l.r.ee"],

  ["ship", "ship", "Sheep:ee sleep:l.ee on a ship,:ih the:th ship:ih slips.:l.ih"],
  ["ship2", "ship", "These:th.ee six:ih students:- keep:ee eating:ee.ih cheap:ee chips.:ih"],
  ["ship3", "ship", "He:ee still:ih.l feels:ee.l ill,:ih.l so he:ee needs:ee to sit.:ih"],
  ["ship4", "ship", "Please:l.ee fill:ih.l in:ih this:th.ih list:l.ih and:ae leave:l.ee.v it:ih here.:r"],
  ["ship5", "ship", "Did:ih she:ee leave:l.ee.v the:th cheap:ee jeans:ee in:ih this:th.ih big:ih ship?:ih"],

  ["ae", "ae", "That:th.ae fat:ae cat:ae sat:ae on Sam's:ae flat:l.ae black:l.ae hat.:ae"],
  ["ae2", "ae", "Dad:ae had:ae a bad:ae plan:l.ae for the:th family:ae.l.ee van.:v.ae"],
  ["ae3", "ae", "Ann:ae ran:r.ae back:ae and:ae grabbed:r.ae a map:ae and:ae a snack.:ae"],
  ["ae4", "ae", "Pack:ae that:th.ae black:l.ae jacket:ae and:ae a hat:ae for:r Japan.:ae"],
  ["ae5", "ae", "Sally:ae.l.ee had:ae a sandwich:ae.w.ih and:ae an apple:ae.l after:ae.r class.:l.ae"],

  ["life", "life", "Could I have:ae.v three:th.r.ee flat:l.ae whites:w and:ae the:th bill,:ih.l please?:l.ee"],
  ["life2", "life", "Where:w.r is:ih the:th nearest:ee.r railway:r.l.w station:- with:w.ih.th a lift?:l.ih"],
  ["life3", "life", "I would:w rather:r.ae.th.r live:l.ih.v near:r the:th river:r.ih.v.r than:th.ae the:th valley.:v.ae.l"],
  ["life4", "life", "We've:w.ee.v been working:w.ih remotely:r.l.ee with:w.ih.th this:th.ih team:ee all:l year.:r"],
  ["life5", "life", "Excuse me,:ee is:ih there:th.r a vegetarian:v.r lunch:l with:w.ih.th rice:r and:ae vegetables?:v.l"],

  // Тест уровня: три фразы от простой к сложной, вместе покрывают все восемь звуков.
  ["test1", "test", "Three:th.r.ee black:l.ae cats:ae live:l.ih.v near:r the:th river.:r.ih.v"],
  ["test2", "test", "Which:w.ih village:v.ih.l were:w.r you living:l.ih.v in:ih last:l.ae winter?:w.ih.r"],
  ["test3", "test", "Although:l.th the:th weather:w.th.r was:w very:v.r.ee rough,:r we:w.ee thoroughly:th.r.l.ee enjoyed the:th valley.:v.ae.l"],
];

export const TWISTERS: Twister[] = LINES.map(([id, group, line]) => ({ id, group, words: parse(line.replaceAll(":-", "")) }));

export function getTwister(id: string | undefined): Twister {
  return TWISTERS.find((t) => t.id === id) ?? TWISTERS[0];
}

export const TEST = ["test1", "test2", "test3"].map((id) => getTwister(id));

export const twistersIn = (group: string) => TWISTERS.filter((t) => t.group === group);

/** Сколько фраз в раунде: балл считаем как среднее арифметическое, одна удачная или неудачная попытка ничего не решает. */
export const ROUND = 5;

// Раунд начинается с указанной фразы и идёт по её теме по кругу, поэтому друг по ссылке читает те же фразы в том же порядке.
export function roundFrom(first: Twister): Twister[] {
  const list = twistersIn(first.group);
  const at = list.findIndex((x) => x.id === first.id);
  // В тесте уровня всего три фразы: старые ссылки из него добираем бытовыми.
  const extra = first.group === "test" ? twistersIn("life") : [];
  return [...list.slice(at), ...list.slice(0, at), ...extra].slice(0, ROUND);
}

// Фраза, где нужный звук встречается чаще всего: для заданий в плане.
export function twisterFor(sound: SoundKey): Twister {
  const count = (t: Twister) => t.words.filter((w) => w.sounds.includes(sound)).length / t.words.length + (t.group === "mix" ? 0 : 0.05);
  return TWISTERS.filter((t) => t.group !== "test").sort((a, b) => count(b) - count(a))[0];
}

export const twisterText = (t: Twister) => t.words.map((x) => x.text).join(" ");

export const normalizeWord = (s: string) => s.toLowerCase().replace(/[^a-z']/g, "");
