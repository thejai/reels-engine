import { AbsoluteFill, Audio, Img, interpolate, OffthreadVideo, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig, type CalculateMetadataFunction } from "remotion";
import { CLIP_FRAMES, clipKey } from "../../clips/clips";
import type { Scene3D, SceneImage } from "../../engine/types";
import { Easing } from "remotion";
import { FlatCaption, FlatScene } from "../flat/Flat";
import { InfoCaption, InfoScene } from "../info/Info";
import { PixelCaption, PixelScene } from "../pixel/Pixel";
import type { SceneFlat, SceneInfo, ScenePixel } from "../../engine/types";
import type { CaptionColor, Shot, Timeline } from "../../engine/types";
import { loadFonts } from "../../lib/fonts";
import { ReelCaption } from "../../three/ReelCaption";
import { Anatomy, SugarMeter } from "../../three/scenes/Anatomy";
import { Brain, DaughterPhone, Plate, ProductFizz, Walk } from "../../three/scenes/More";
import { PapaTable } from "../../three/scenes/PapaTable";

loadFonts();

export type StoryReelProps = {
  reelId: string;
  timeline?: Timeline;
  /** play pre-rendered 3D clips instead of rendering WebGL live (fast path for servers) */
  useClips?: boolean;
  /** where shot audio is served from (the worker serves new files over HTTP); default: bundled public dir */
  assetBase?: string;
};

/** A generated still that never sits still: Ken Burns move + slow drift, eased. */
const ImageScene: React.FC<{ scene: SceneImage; src: (p: string) => string }> = ({ scene, src }) => {
  const f = useCurrentFrame();
  const { durationInFrames: d } = useVideoConfig();
  const t = interpolate(f, [0, d], [0, 1], { extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  let scale = 1.08;
  let x = 0;
  let y = 0;
  let rot = 0;
  switch (scene.camera) {
    case "zoom-in":
      scale = 1.04 + t * 0.16;
      break;
    case "zoom-out":
      scale = 1.22 - t * 0.16;
      break;
    case "pan-left":
      scale = 1.16;
      x = 40 - t * 80;
      break;
    case "pan-right":
      scale = 1.16;
      x = -40 + t * 80;
      break;
    case "pan-up":
      scale = 1.16;
      y = 50 - t * 100;
      break;
    case "shake":
      scale = 1.12 + t * 0.06;
      x = Math.sin(f * 1.7) * 6 * (1 - t);
      rot = Math.sin(f * 1.3) * 0.6 * (1 - t);
      break;
  }
  return (
    <AbsoluteFill style={{ backgroundColor: "#000", overflow: "hidden" }}>
      <Img src={src(scene.src)} style={{ width: "100%", height: "100%", objectFit: "cover", transform: `translate(${x}px, ${y}px) scale(${scale}) rotate(${rot}deg)` }} />
      {/* top scrim so captions stay readable on any image */}
      <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0) 30%, rgba(0,0,0,0) 72%, rgba(0,0,0,0.35) 100%)" }} />
    </AbsoluteFill>
  );
};

/** Fast path: a pre-rendered 3D clip, time-stretched to the shot's length. */
const ClipScene: React.FC<{ scene: Scene3D; src: (p: string) => string }> = ({ scene, src }) => {
  const { durationInFrames } = useVideoConfig();
  const key = clipKey(scene);
  const rate = Math.min(2, Math.max(0.5, CLIP_FRAMES / durationInFrames));
  return (
    <AbsoluteFill>
      <OffthreadVideo src={staticFile(`clips/${key}.mp4`)} playbackRate={rate} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      {scene.kind === "product-fizz" && scene.productImage && (
        // product overlaid in 2D so one clip works for every product
        <Img src={/^https?:/.test(scene.productImage) ? scene.productImage : src(scene.productImage)} style={{ position: "absolute", left: 150, top: 760, height: 560, transform: "rotate(-4deg)", filter: "drop-shadow(0 24px 30px rgba(0,0,0,0.5))" }} />
      )}
      {scene.kind === "anatomy" && scene.meter !== false && <SugarMeter mode={scene.mode} />}
    </AbsoluteFill>
  );
};

const BADGE: Record<CaptionColor, string> = { orange: "#ff5a1f", yellow: "#ffc531", green: "#3fd75c" };

const Badges: React.FC<{ items: string[]; active: number; color?: CaptionColor }> = ({ items, active, color = "orange" }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame, fps, config: { damping: 10 } });
  return (
    <div style={{ position: "absolute", bottom: 380, left: 0, right: 0, display: "flex", justifyContent: "center", gap: 26 }}>
      {items.map((label, i) => {
        const on = i <= active;
        const cur = i === active;
        return (
          <div
            key={i}
            style={{
              width: 190,
              height: 190,
              borderRadius: 26,
              background: on ? BADGE[color] : "rgba(30,20,16,0.75)",
              border: `4px solid ${on ? "#fff3" : "rgba(255,255,255,0.15)"}`,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              fontFamily: "Anton",
              color: on ? "#1a0d08" : "rgba(255,255,255,0.5)",
              transform: `scale(${cur ? 0.85 + pop * 0.2 : 1})`,
              boxShadow: cur ? `0 0 40px ${BADGE[color]}` : "none",
            }}
          >
            <div style={{ fontSize: 86, lineHeight: 1 }}>{i + 1}</div>
            <div style={{ fontSize: 26, textTransform: "uppercase", textAlign: "center", padding: "0 8px" }}>{label}</div>
          </div>
        );
      })}
    </div>
  );
};

const Cta: React.FC<{ keyword: string; disclaimer?: string }> = ({ keyword, disclaimer }) => {
  const frame = useCurrentFrame();
  const typed = keyword.slice(0, Math.max(0, Math.floor((frame - 6) / 3)));
  return (
    <>
      <div style={{ position: "absolute", bottom: 560, left: 0, right: 0, display: "flex", justifyContent: "center" }}>
        <div style={{ background: "rgba(255,255,255,0.95)", borderRadius: 40, padding: "18px 44px", fontFamily: "Anton", fontSize: 84, color: "#1a0d08", boxShadow: "0 10px 40px rgba(0,0,0,0.5)" }}>
          COMMENT: {typed}
          <span style={{ opacity: frame % 16 < 8 ? 1 : 0 }}>|</span>
        </div>
      </div>
      {disclaimer && (
        <div style={{ position: "absolute", bottom: 400, left: 90, right: 90, textAlign: "center", fontFamily: "Inter", fontWeight: 600, fontSize: 30, color: "rgba(255,255,255,0.8)", background: "rgba(0,0,0,0.45)", borderRadius: 18, padding: "14px 20px" }}>
          {disclaimer}
        </div>
      )}
    </>
  );
};

const SceneFor: React.FC<{ shot: Shot; useClips?: boolean; src: (p: string) => string }> = ({ shot, useClips, src }) => {
  const s = shot.scene;
  if (s.kind === "image") return <ImageScene scene={s} src={src} />;
  if (useClips && !/^(fv|ig|px)-/.test(s.kind)) return <ClipScene scene={s as Scene3D} src={src} />;
  if (s.kind.startsWith("fv-")) return <FlatScene spec={s as SceneFlat} />;
  if (s.kind.startsWith("ig-")) return <InfoScene spec={s as SceneInfo} />;
  if (s.kind.startsWith("px-")) return <PixelScene spec={s as ScenePixel} />;
  switch (s.kind) {
    case "papa-table":
      return <PapaTable spec={s} />;
    case "anatomy":
      return (
        <>
          <Anatomy spec={s} />
          {s.meter !== false && <SugarMeter mode={s.mode} />}
        </>
      );
    case "brain":
      return <Brain spec={s} />;
    case "daughter-phone":
      return <DaughterPhone />;
    case "product-fizz":
      return <ProductFizz spec={s} />;
    case "walk":
      return <Walk />;
    case "plate":
      return <Plate spec={s} />;
    case "cta":
      return <PapaTable spec={{ kind: "papa-table", action: "awake", camera: "push" }} />;
    default:
      return null;
  }
};

/** A quick zoom-in on every cut: the reference reels never sit still. */
const PunchIn: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const f = useCurrentFrame();
  const scale = interpolate(f, [0, 6], [1.12, 1], { extrapolateRight: "clamp" });
  return <AbsoluteFill style={{ transform: `scale(${scale})` }}>{children}</AbsoluteFill>;
};

const CaptionFor: React.FC<{ shot: Shot; format: string; words: { start: number }[]; punchAt: number; fps: number }> = ({ shot, format, words, punchAt, fps }) => {
  if (format === "flat-vector-science") return <FlatCaption text={[shot.caption.top, shot.caption.punch].filter(Boolean).join(" ")} words={words} fps={fps} />;
  if (format === "infographic-explainer") return <InfoCaption top={shot.caption.top} punch={shot.caption.punch} />;
  if (format === "pixel-cutaway-timelapse")
    return <PixelCaption stamp={shot.scene.kind === "px-cutaway" ? shot.scene.stamp : undefined} top={shot.caption.top} punch={shot.caption.punch} />;
  return <ReelCaption cues={[{ from: 0, top: shot.caption.top, punch: shot.caption.punch, punchAt, color: shot.caption.color }]} />;
};

export const StoryReel: React.FC<StoryReelProps> = ({ timeline, useClips, assetBase }) => {
  const src = (p: string) => (assetBase ? `${assetBase}/${p}` : staticFile(p));
  if (!timeline) return null;
  const format = timeline.script.format;
  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      {timeline.shots.map((t, i) => {
        const raw = timeline.script.shots[i]!;
        const shot: Shot =
          assetBase && "productImage" in raw.scene && raw.scene.productImage && !/^https?:/.test(raw.scene.productImage)
            ? { ...raw, scene: { ...raw.scene, productImage: `${assetBase}/${raw.scene.productImage}` } as Shot["scene"] }
            : raw;
        const pw = shot.caption.punchWord;
        const punchAt = pw !== undefined && t.words[pw] ? Math.round(t.words[pw]!.start * timeline.fps) : Math.round(t.frames * 0.35);
        return (
          <Sequence key={i} from={t.from} durationInFrames={t.frames} name={`${i + 1}. ${shot.scene.kind}`}>
            <PunchIn>
              <SceneFor shot={shot} useClips={useClips} src={src} />
            </PunchIn>
            {format === "3d-cartoon-story" && <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.6) 100%)" }} />}
            <CaptionFor shot={shot} format={format} words={t.words} punchAt={punchAt} fps={timeline.fps} />
            {shot.badges && <Badges {...shot.badges} />}
            {(shot.scene.kind === "cta" || shot.scene.kind.endsWith("-cta") || (shot.scene.kind === "image" && i === timeline.shots.length - 1 && timeline.script.keyword)) && (
              <Cta keyword={"keyword" in shot.scene ? shot.scene.keyword : timeline.script.keyword ?? "FIZZ"} disclaimer={timeline.script.disclaimer} />
            )}
            {t.audio && <Audio src={src(t.audio)} />}
            {/* sound design: whoosh on the cut, pop when the punch lands, fizz on product shots */}
            {shot.sfx !== "none" && i > 0 && <Audio src={staticFile(`sfx/${shot.sfx ?? "whoosh"}.mp3`)} volume={0.35} />}
            {shot.caption.punch && (
              <Sequence from={punchAt} layout="none">
                <Audio src={staticFile("sfx/pop.mp3")} volume={0.4} />
              </Sequence>
            )}
            {(shot.scene.kind.includes("product") || shot.sfx === "fizz") && <Audio src={staticFile("sfx/fizz.mp3")} volume={0.45} />}
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};

export const calculateStoryMetadata: CalculateMetadataFunction<StoryReelProps> = async ({ props }) => {
  // the worker passes the timeline directly; Studio/CLI read it from the public folder
  const timeline = props.timeline ?? ((await (await fetch(staticFile(`reels/${props.reelId}/timeline.json`))).json()) as Timeline);
  return { durationInFrames: timeline.totalFrames, fps: timeline.fps, props: { ...props, timeline } };
};
