import { Composition } from "remotion";
import { Launch, TOTAL } from "./Launch";

// Одна композиция в двух форматах: 9:16 для TikTok и Reels, 16:9 для X.
export const Root = () => (
  <>
    <Composition id="LaunchVertical" component={Launch} durationInFrames={TOTAL} fps={30} width={1080} height={1920} />
    <Composition id="LaunchWide" component={Launch} durationInFrames={TOTAL} fps={30} width={1920} height={1080} />
  </>
);
