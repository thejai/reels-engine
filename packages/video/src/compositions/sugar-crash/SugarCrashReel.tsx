import { AbsoluteFill, Series } from "remotion";
import { Background } from "../../components/Background";
import { loadFonts } from "../../lib/fonts";
import { sugarCrashScript as s } from "./script";
import { Chai } from "./scenes/Chai";
import { Cta } from "./scenes/Cta";
import { Cycle } from "./scenes/Cycle";
import { Graph } from "./scenes/Graph";
import { Hook } from "./scenes/Hook";
import { ProductMoment } from "./scenes/ProductMoment";
import { Result } from "./scenes/Result";
import { Routine } from "./scenes/Routine";

loadFonts();

const SCENES = [
  { key: "hook", frames: s.hook.frames, El: Hook },
  { key: "chai", frames: s.chai.frames, El: Chai },
  { key: "graph", frames: s.graph.frames, El: Graph },
  { key: "cycle", frames: s.cycle.frames, El: Cycle },
  { key: "product", frames: s.product.frames, El: ProductMoment },
  { key: "routine", frames: s.routine.frames, El: Routine },
  { key: "result", frames: s.result.frames, El: Result },
  { key: "cta", frames: s.cta.frames, El: Cta },
] as const;

export const SugarCrashReel: React.FC = () => (
  <AbsoluteFill>
    <Background />
    <Series>
      {SCENES.map(({ key, frames, El }) => (
        <Series.Sequence key={key} durationInFrames={frames} name={key}>
          <El />
        </Series.Sequence>
      ))}
    </Series>
  </AbsoluteFill>
);
