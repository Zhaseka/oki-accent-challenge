import { isLang, type Lang } from "./i18n";
import { SOUNDS, type SoundKey } from "./sounds";
import { getTwister } from "./twisters";

// Вызов живёт прямо в ссылке: без базы и регистрации, друг открывает и сразу играет.
// Подделать результат можно, для демо это осознанный компромисс (см. README).
export type ChallengeData = { n: string; s: number; t: string; w?: SoundKey; l?: Lang; /** Балл — среднее за раунд. В ссылках до третьей версии он за одну фразу. */ avg?: boolean };

/** Имя, если человек его не ввёл. На экране переводится. */
export const NO_NAME = "Друг";

const toB64url = (s: string) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(s)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

const fromB64url = (s: string) => {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder().decode(Uint8Array.from(b, (c) => c.charCodeAt(0)));
};

export const cleanName = (n: unknown) =>
  typeof n === "string" ? n.replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 18) : "";

export function encodeChallenge(c: ChallengeData): string {
  return toB64url(JSON.stringify({ v: 3, n: cleanName(c.n), s: c.s, t: c.t, w: c.w, l: c.l === "kk" ? "kk" : undefined }));
}

export function decodeChallenge(d: string | null | undefined): ChallengeData | null {
  if (!d) return null;
  try {
    const raw = JSON.parse(fromB64url(d));
    // Ссылки без версии сделаны на старой, мягкой шкале: пересчитываем, иначе такой счёт нельзя побить.
    const s = Math.round(Number(raw.s) * (raw.v >= 2 ? 1 : 0.84));
    if (!Number.isFinite(s) || s < 0 || s > 100) return null;
    return {
      n: cleanName(raw.n) || NO_NAME,
      s,
      t: getTwister(raw.t).id,
      w: raw.w in SOUNDS ? raw.w : undefined,
      l: isLang(raw.l) ? raw.l : undefined,
      avg: raw.v >= 3,
    };
  } catch {
    return null;
  }
}
