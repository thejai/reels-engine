import { Composition } from "remotion";
import { ProofHook } from "./compositions/proof3d/ProofHook";
import { Placeholder } from "./compositions/placeholder/Placeholder";
import { SugarCrashReel } from "./compositions/sugar-crash/SugarCrashReel";
import { sugarCrashDuration } from "./compositions/sugar-crash/script";
import { REEL } from "./lib/theme";

export const RemotionRoot: React.FC = () => (
  <>
    <Composition
      id="SugarCrashReel"
      component={SugarCrashReel}
      durationInFrames={sugarCrashDuration}
      {...REEL}
    />
    <Composition id="ProofHook3D" component={ProofHook} durationInFrames={150} {...REEL} />
    <Composition
      id="Placeholder"
      component={Placeholder}
      durationInFrames={REEL.fps * 5}
      defaultProps={{ title: "reels-engine\n*placeholder*" }}
      {...REEL}
    />
  </>
);
