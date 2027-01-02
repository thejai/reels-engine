import { Composition } from "remotion";
import { ProofHook } from "./compositions/proof3d/ProofHook";
import { StoryReel, calculateStoryMetadata } from "./formats/cartoon3d/StoryReel";
import { Clip3D } from "./clips/Clip3D";
import { CLIP_FRAMES } from "./clips/clips";
import { PlaceSheet, TestSheet } from "./toon/TestSheet";
import { calculateJeeMetadata, JeeReel } from "./jee/JeeReel";
import { ToonReel, calculateToonMetadata } from "./toon/ToonReel";
import { Placeholder } from "./compositions/placeholder/Placeholder";
import { SugarCrashReel } from "./compositions/sugar-crash/SugarCrashReel";
import { sugarCrashDuration } from "./compositions/sugar-crash/script";
import { REEL } from "./lib/theme";
import { ProjTest } from "./proj/ProjTest";
import { ProjReel, calculateProjMetadata } from "./proj/ProjReel";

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
      id="StoryReel"
      component={StoryReel}
      durationInFrames={300}
      defaultProps={{ reelId: "sugar-crash-3d" }}
      calculateMetadata={calculateStoryMetadata}
      {...REEL}
    />
    <Composition id="Clip3D" component={Clip3D} durationInFrames={CLIP_FRAMES} defaultProps={{ scene: { kind: "walk" as const } }} {...REEL} />
    <Composition id="ToonReel" component={ToonReel} durationInFrames={300} defaultProps={{ reelId: "toon-demo" }} calculateMetadata={calculateToonMetadata} {...REEL} />
    <Composition id="JeeReel" component={JeeReel} durationInFrames={300} defaultProps={{ reelId: "jee-test" }} calculateMetadata={calculateJeeMetadata} {...REEL} />
    <Composition id="ProjReel" component={ProjReel} durationInFrames={300} defaultProps={{ variant: "fail" as const, timeline: { id: "fail", fps: 30, frames: 300, total: 10, lines: [], ev: {} } }} calculateMetadata={calculateProjMetadata} {...REEL} />
    <Composition id="ProjTest" component={ProjTest} durationInFrames={30} defaultProps={{ cam: "wide" as const, ta: 1, tb: 1.7 }} {...REEL} />
    <Composition id="ToonTest" component={TestSheet} durationInFrames={60} {...REEL} />
    <Composition id="PlaceSheet" component={PlaceSheet} durationInFrames={60} defaultProps={{ style: "cel", time: "day" as const }} {...REEL} />
    <Composition
      id="Placeholder"
      component={Placeholder}
      durationInFrames={REEL.fps * 5}
      defaultProps={{ title: "reels-engine\n*placeholder*" }}
      {...REEL}
    />
  </>
);
