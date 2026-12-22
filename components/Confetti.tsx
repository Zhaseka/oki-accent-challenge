// Залп конфетти из окна при высоком балле. Только CSS: каждой бумажке свои угол, дальность и задержка.
const COLORS = ["#f3eddf", "#141210", "#ffd23f", "#1d7a4b", "#fff7ee"];

// Детерминированный «случай», чтобы рендер был чистым и одинаковым на сервере и клиенте.
const rnd = (i: number, k: number) => {
  const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

export function Confetti({ count = 42 }: { count?: number }) {
  return (
    <div className="confetti" aria-hidden>
      {Array.from({ length: count }, (_, i) => {
        const angle = -90 + (rnd(i, 1) - 0.5) * 150;
        const dist = 120 + rnd(i, 2) * 220;
        const rad = (angle * Math.PI) / 180;
        return (
          <i
            key={i}
            style={
              {
                "--dx": `${Math.cos(rad) * dist}px`,
                "--dy": `${Math.sin(rad) * dist}px`,
                "--rot": `${(rnd(i, 3) - 0.5) * 900}deg`,
                "--d": `${Math.round(rnd(i, 4) * 120)}ms`,
                background: COLORS[i % COLORS.length],
                width: 6 + rnd(i, 5) * 8,
                height: 10 + rnd(i, 6) * 10,
              } as React.CSSProperties
            }
          />
        );
      })}
    </div>
  );
}
