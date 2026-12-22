import { SOUNDS, type SoundKey } from "./sounds";
import { getTwister } from "./twisters";

// Вызов живёт прямо в ссылке: без базы и регистрации, друг открывает и сразу играет.
// Подделать результат можно, для демо это осознанный компромисс (см. README).
export type ChallengeData = { n: string; s: number; t: string; w?: SoundKey };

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
  return toB64url(JSON.stringify({ v: 2, ...c, n: cleanName(c.n) }));
}

export function decodeChallenge(d: string | null | undefined): ChallengeData | null {
  if (!d) return null;
  try {
    const raw = JSON.parse(fromB64url(d));
    // Ссылки без версии сделаны на старой, мягкой шкале: пересчитываем, иначе такой счёт нельзя побить.
    const s = Math.round(Number(raw.s) * (raw.v === 2 ? 1 : 0.84));
    if (!Number.isFinite(s) || s < 0 || s > 100) return null;
    return {
      n: cleanName(raw.n) || "Друг",
      s,
      t: getTwister(raw.t).id,
      w: raw.w in SOUNDS ? raw.w : undefined,
    };
  } catch {
    return null;
  }
}
