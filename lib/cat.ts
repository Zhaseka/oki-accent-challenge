// Кот-маскот одной SVG-строкой: её используют и UI, и OG-карточка (как data URI).
export type Mood = "happy" | "wow" | "meh";

export function catSvg(mood: Mood = "happy"): string {
  const eyes =
    mood === "happy"
      ? `<path d="M70 104 q10 -12 20 0" stroke="#2a1d12" stroke-width="6" fill="none" stroke-linecap="round"/>
         <path d="M130 104 q10 -12 20 0" stroke="#2a1d12" stroke-width="6" fill="none" stroke-linecap="round"/>`
      : mood === "wow"
        ? `<circle cx="80" cy="102" r="11" fill="#2a1d12"/><circle cx="140" cy="102" r="11" fill="#2a1d12"/>
           <circle cx="84" cy="98" r="4" fill="#fff"/><circle cx="144" cy="98" r="4" fill="#fff"/>`
        : `<path d="M68 102 h24" stroke="#2a1d12" stroke-width="6" stroke-linecap="round"/>
           <path d="M128 102 h24" stroke="#2a1d12" stroke-width="6" stroke-linecap="round"/>`;
  const mouth =
    mood === "wow"
      ? `<ellipse cx="110" cy="138" rx="9" ry="11" fill="#2a1d12"/>`
      : mood === "meh"
        ? `<path d="M98 140 q12 -6 24 0" stroke="#2a1d12" stroke-width="5" fill="none" stroke-linecap="round"/>`
        : `<path d="M96 132 q7 10 14 0 q7 10 14 0" stroke="#2a1d12" stroke-width="5" fill="none" stroke-linecap="round"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 200" width="220" height="200">
  <path d="M38 78 L46 14 L92 50 Z" fill="#ff8a2a"/><path d="M182 78 L174 14 L128 50 Z" fill="#ff8a2a"/>
  <path d="M50 62 L54 30 L78 50 Z" fill="#ffc9a3"/><path d="M170 62 L166 30 L142 50 Z" fill="#ffc9a3"/>
  <ellipse cx="110" cy="112" rx="86" ry="74" fill="#ff8a2a"/>
  <path d="M110 40 q-8 14 0 26 q8 -12 0 -26" fill="#e46e12"/>
  <ellipse cx="110" cy="138" rx="44" ry="32" fill="#fff4e8"/>
  ${eyes}
  <path d="M104 122 h12 l-6 7 z" fill="#ff5a6e"/>
  ${mouth}
  <g stroke="#2a1d12" stroke-width="3" stroke-linecap="round" opacity=".55">
    <path d="M60 128 L22 122"/><path d="M60 138 L22 142"/><path d="M160 128 L198 122"/><path d="M160 138 L198 142"/>
  </g>
  <ellipse cx="60" cy="128" rx="10" ry="6" fill="#ff6f86" opacity=".35"/><ellipse cx="160" cy="128" rx="10" ry="6" fill="#ff6f86" opacity=".35"/>
</svg>`;
}

export const moodFor = (score: number): Mood => (score >= 80 ? "wow" : score >= 60 ? "happy" : "meh");

// Ранги вместо сухой оценки: их хочется показать друзьям.
export const verdictFor = (score: number) =>
  score >= 90
    ? "Почти носитель"
    : score >= 80
      ? "Звучишь как в сериале"
      : score >= 65
        ? "Уверенный турист"
        : score >= 45
          ? "Акцент из 9 класса"
          : "Только разогреваешься";
