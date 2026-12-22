import { Fragment } from "react";
import type { Assessment } from "@/lib/assess";
import type { Twister } from "@/lib/twisters";

export const tone = (x: number) => (x >= 64 ? "good" : x >= 45 ? "mid" : "bad");

// Фраза одна и та же во всех состояниях: подсвечивается при чтении, красится по баллам в результате.
export function TwisterWords({ twister, said, result }: { twister: Twister; said?: Set<number>; result: Assessment | null }) {
  return (
    <p className="twister" lang="en">
      {twister.words.map((w, i) => {
        const r = result?.words[i];
        const cls = r ? `w ${tone(r.accuracy)}${r.error === "Omission" ? " omit" : ""}` : said?.has(i) ? "w said" : "w";
        return (
          <Fragment key={i}>
            <span
              className={cls}
              // Штамп по словам: интервалы сокращаются к концу фразы, поэтому группа читается волной, а не очередью.
              style={
                r
                  ? ({
                      "--d": `${Math.round(120 * Math.sqrt(i) * 1.6)}ms`,
                    } as React.CSSProperties)
                  : undefined
              }
            >
              {w.text}
              {r && <sup>{r.error === "Omission" ? "—" : r.accuracy}</sup>}
            </span>{" "}
          </Fragment>
        );
      })}
    </p>
  );
}
