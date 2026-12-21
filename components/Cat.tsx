import { catSvg, type Mood } from "@/lib/cat";

export function Cat({ mood = "happy", size = 96, className }: { mood?: Mood; size?: number; className?: string }) {
  return (
    <span
      className={className}
      style={{ display: "inline-block", width: size, height: (size * 200) / 220 }}
      aria-hidden
      dangerouslySetInnerHTML={{ __html: catSvg(mood).replace('width="220" height="200"', 'width="100%" height="100%"') }}
    />
  );
}
