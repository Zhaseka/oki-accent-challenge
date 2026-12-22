import type { MouthShape } from "@/lib/sounds";
import { useLang } from "./Lang";

// Схема «правильного» рта для звука: губы, зубы, язык. Рисуется из параметров, без картинок.
export function MouthDiagram({ shape, size = 160 }: { shape: MouthShape; size?: number }) {
  const { t } = useLang();
  const cx = 100;
  const cy = 70;
  const rx = 22 + shape.width * 52;
  const ry = 5 + shape.open * 34;
  const lip = 9 + shape.round * 6;
  const innerRx = Math.max(6, rx - lip);
  const innerRy = Math.max(2, ry - lip * 0.5);

  return (
    <svg viewBox="0 0 200 140" width={size} height={(size * 140) / 200} role="img" aria-label={t("Правильная форма рта")}>
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry + lip * 0.6} fill="#e8616f" />
      <clipPath id="mouth-in">
        <ellipse cx={cx} cy={cy} rx={innerRx} ry={innerRy} />
      </clipPath>
      <ellipse cx={cx} cy={cy} rx={innerRx} ry={innerRy} fill="#3a1414" />
      <g clipPath="url(#mouth-in)">
        {shape.teeth !== "none" && (
          <rect x={cx - innerRx} y={cy - innerRy} width={innerRx * 2} height={Math.max(4, innerRy * 0.55)} fill="#fff" rx="3" />
        )}
        {shape.teeth === "both" && (
          <rect x={cx - innerRx} y={cy + innerRy * 0.5} width={innerRx * 2} height={innerRy} fill="#fff" rx="3" />
        )}
        {shape.tongue === "between" && <ellipse cx={cx} cy={cy + 2} rx={innerRx * 0.55} ry={Math.max(4, innerRy * 0.55)} fill="#ff8f9c" />}
      </g>
      {shape.lipUnderTeeth && <rect x={cx - innerRx * 0.7} y={cy - 3} width={innerRx * 1.4} height="6" fill="#fff" rx="3" />}
    </svg>
  );
}
