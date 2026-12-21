import type { SoundKey } from "./sounds";

export type TwisterWord = { text: string; sounds: SoundKey[] };
export type Twister = { id: string; label: string; words: TwisterWord[] };

const w = (text: string, ...sounds: SoundKey[]): TwisterWord => ({ text, sounds });

export const TWISTERS: Twister[] = [
  {
    id: "mix",
    label: "Микс",
    words: [
      w("Three", "th", "r", "ee"),
      w("wild", "w", "l"),
      w("rabbits", "r", "ae", "ih"),
      w("very", "v", "r", "ee"),
      w("rarely", "r", "l", "ee"),
      w("leave", "l", "ee", "v"),
      w("the", "th"),
      w("valley.", "v", "ae", "l"),
    ],
  },
  {
    id: "th",
    label: "th",
    words: [
      w("Three", "th", "r", "ee"),
      w("thin", "th", "ih"),
      w("thieves", "th", "ee", "v"),
      w("thought", "th"),
      w("a"),
      w("thousand", "th"),
      w("thoughts.", "th"),
    ],
  },
  {
    id: "rl",
    label: "r / l",
    words: [
      w("Red", "r"),
      w("lorry,", "l", "r", "ee"),
      w("yellow", "l"),
      w("lorry,", "l", "r", "ee"),
      w("really", "r", "ee", "l"),
      w("rolling", "r", "l", "ih"),
      w("right.", "r"),
    ],
  },
  {
    id: "wv",
    label: "w / v",
    words: [
      w("Very", "v", "r", "ee"),
      w("well,", "w", "l"),
      w("Victor,", "v", "ih"),
      w("we", "w", "ee"),
      w("will", "w", "ih", "l"),
      w("win", "w", "ih"),
      w("the", "th"),
      w("vote.", "v"),
    ],
  },
  {
    id: "ship",
    label: "ee / i",
    words: [
      w("Sheep", "ee"),
      w("sleep", "l", "ee"),
      w("on"),
      w("a"),
      w("ship,", "ih"),
      w("the", "th"),
      w("ship", "ih"),
      w("slips.", "l", "ih"),
    ],
  },
];

export function getTwister(id: string | undefined): Twister {
  return TWISTERS.find((t) => t.id === id) ?? TWISTERS[0];
}

export const twisterText = (t: Twister) => t.words.map((x) => x.text).join(" ");

export const normalizeWord = (s: string) => s.toLowerCase().replace(/[^a-z']/g, "");
