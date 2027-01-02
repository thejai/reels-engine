import { AbsoluteFill, Audio, Easing, Img, interpolate, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig, type CalculateMetadataFunction } from "remotion";
import { asset } from "../lib/asset";
import { loadFonts } from "../lib/fonts";
import { seeded } from "../lib/random";
import { BodyScene } from "./body";
import { BhaktiBorder, BhaktiCaption, DevotionalShot } from "./devotional";
import { CollageShot, DiagramShot, KineticShot, MapShot, PlaceShot } from "./scenes";
import { Prop, Thought } from "./props";
import { Character, handPosition, mixPose, POSES, type PoseName } from "./rig";
import { SetBackdrop } from "./sets";
import { TOON_STYLES, type ToonStyle } from "./styles";
import { ASPECT_SIZE, type ToonScript, type ToonShot } from "./types";

loadFonts();

export type ToonTimeline = {
  script: ToonScript;
  fps: number;
  /** one continuous voice take for the whole reel (newer timelines); older ones carry audio per shot */
  audio?: string | null;
  shots: { from: number; frames: number; audio: string | null; words: { text: string; start: number; end: number }[] }[];
  totalFrames: number;
};
export type ToonReelProps = {
  reelId: string;
  timeline?: ToonTimeline;
  assetBase?: string;
  /** pixel-art pass 1: draw only the scenes (rendered at native low resolution) */
  stageOnly?: boolean;
  /** pixel-art pass 2: folder of low-res PNG frames (frame-0000.png…) to upscale with nearest-neighbour */
  pixelSource?: string;
};

const ease = Easing.bezier(0.33, 0, 0.2, 1);

const ShotStage: React.FC<{ shot: ToonShot; script: ToonScript; style: ToonStyle; W: number; H: number; src: (p: string) => string }> = ({ shot, script, style, W, H, src }) => {
  const frame = useCurrentFrame();
  const { durationInFrames: d, fps } = useVideoConfig();
  const sc = shot.scene;
  const gy = H * 0.78;
  const charH = (W > H ? H * 0.62 : H * 0.4) * (W > H ? 1 : 1.05);
  const t = interpolate(frame, [0, d], [0, 1], { extrapolateRight: "clamp" });
  // the action lands at ~40% of the shot
  const act = spring({ frame: frame - Math.round(d * 0.35), fps, config: { damping: 14, stiffness: 120 } });

  if (sc.kind === "devotional") return <DevotionalShot sc={sc} W={W} H={H} />;
  if (sc.kind === "place") return <PlaceShot sc={sc} style={style} W={W} H={H} />;
  if (sc.kind === "map") return <MapShot sc={sc} style={style} W={W} H={H} />;
  if (sc.kind === "diagram") return <DiagramShot sc={sc} style={style} W={W} H={H} />;
  if (sc.kind === "kinetic") return <KineticShot sc={sc} style={style} W={W} H={H} />;
  if (sc.kind === "collage") return <CollageShot sc={sc} style={style} W={W} H={H} />;
  if (sc.kind === "body") {
    return (
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <BodyScene organ={sc.organ} state={sc.state} label={sc.label} style={style} W={W} H={H} frame={frame} />
      </svg>
    );
  }

  if (sc.kind === "product-hero") {
    const s = spring({ frame, fps, config: { damping: 12 } });
    const presenter = sc.presenter ? script.cast.find((c) => c.id === sc.presenter) : null;
    return (
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <SetBackdrop set={sc.set} time="day" style={style} W={W} H={H} frame={frame} />
        <circle cx={W / 2} cy={H * 0.5} r={Math.min(W, H) * 0.34 * s} fill={style.palette.gold} opacity={0.28} />
        {presenter && (
          <g transform={`translate(${W * 0.26} ${gy})`}>
            <Character look={presenter.look} style={style} pose={mixPose(POSES.stand, POSES.present, act)} expression="happy" frame={frame} height={charH} />
          </g>
        )}
        {script.productImage && (
          <g transform={`translate(${presenter ? W * 0.64 : W / 2} ${H * 0.52}) scale(${0.6 + s * 0.4}) rotate(${(1 - s) * -10})`}>
            <Prop kind="product" style={style} frame={frame} size={Math.min(W, H) * 0.62} productSrc={src(script.productImage)} />
          </g>
        )}
        <g transform={`translate(${W * 0.82} ${H * 0.32})`}>
          <Prop kind="sparkles" style={style} frame={frame} size={Math.min(W, H) * 0.2} />
        </g>
      </svg>
    );
  }

  // character scene
  const focusActor = sc.cast.find((a) => a.id === sc.focus) ?? sc.cast[0];
  const fxp = (focusActor?.x ?? 0.5) * W;
  let zoom = 1;
  let cx = W / 2;
  let cy = H / 2;
  switch (sc.camera) {
    case "medium":
      // waist-up framing
      zoom = 1.32 + t * 0.05;
      cx = fxp;
      cy = gy - charH * 0.62;
      break;
    case "close":
      // head-and-shoulders, the whole face always in frame
      zoom = 1.75 + t * 0.06;
      cx = fxp;
      cy = gy - charH * 0.74;
      break;
    case "push":
      zoom = interpolate(t, [0, 1], [1.05, 1.4], { easing: ease });
      cx = interpolate(t, [0, 1], [W / 2, fxp]);
      cy = interpolate(t, [0, 1], [H / 2, gy - charH * 0.6]);
      break;
    case "pan":
      zoom = 1.25;
      cx = interpolate(t, [0, 1], [W * 0.38, W * 0.62], { easing: ease });
      cy = gy - charH * 0.5;
      break;
    case "shake":
      zoom = 1.3;
      cx = fxp + Math.sin(frame * 1.9) * 10 * (1 - t);
      cy = gy - charH * 0.6 + Math.cos(frame * 2.3) * 8 * (1 - t);
      break;
    default:
      zoom = 1.04 + t * 0.04;
  }
  // keep the camera inside the set
  const half = (v: number, size: number) => Math.min(size - size / (2 * zoom), Math.max(size / (2 * zoom), v));
  const tx = W / 2 - half(cx, W) * zoom;
  const ty = H / 2 - half(cy, H) * zoom;

  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} shapeRendering={style.pixel ? "crispEdges" : undefined}>
      <defs>
        <filter id="paperShadow">
          <feDropShadow dx="8" dy="10" stdDeviation="4" floodColor="#000" floodOpacity="0.35" />
        </filter>
      </defs>
      <g transform={`translate(${tx} ${ty}) scale(${zoom})`}>
        <SetBackdrop set={sc.set} time={sc.time} style={style} W={W} H={H} frame={frame} />
        {sc.cast.map((a) => {
          const member = script.cast.find((c) => c.id === a.id);
          if (!member) return null;
          const from = POSES[a.pose as PoseName] ?? POSES.stand;
          const to = POSES[(a.toPose ?? a.pose) as PoseName] ?? from;
          const pose = mixPose(from, to, act);
          let x = a.x * W;
          const walking = !!a.walk && a.walk !== "none";
          if (a.walk === "in-left") x = interpolate(t, [0, 0.6], [-W * 0.2, a.x * W], { extrapolateRight: "clamp", easing: ease });
          if (a.walk === "in-right") x = interpolate(t, [0, 0.6], [W * 1.2, a.x * W], { extrapolateRight: "clamp", easing: ease });
          if (a.walk === "out-left") x = interpolate(t, [0.3, 1], [a.x * W, -W * 0.25], { extrapolateLeft: "clamp", easing: ease });
          if (a.walk === "out-right") x = interpolate(t, [0.3, 1], [a.x * W, W * 1.25], { extrapolateLeft: "clamp", easing: ease });
          const stillWalking = walking && ((a.walk!.startsWith("in") && t < 0.6) || (a.walk!.startsWith("out") && t > 0.3));
          const facing = a.facing ?? (a.walk === "in-right" || a.walk === "out-left" ? -1 : 1);
          const expression = act > 0.5 && a.toExpression ? a.toExpression : a.expression;
          const held = sc.props.filter((p) => p.inHand === a.id);
          const hp = handPosition(member.look, style, pose, charH);
          return (
            <g key={a.id} transform={`translate(${x} ${gy})`}>
              {style.joints && (
                <g transform="translate(9 6)" opacity={0.2}>
                  <Character look={{ ...member.look, skin: "#000", top: "#000", bottom: "#000", hairColor: "#000", dupatta: member.look.dupatta ? "#000" : undefined, pattern: "none" }} style={{ ...style, outline: "#000" }} pose={pose} expression={expression} frame={frame + a.x * 50} walking={stillWalking} behind={a.behind} height={charH} facing={facing} />
                </g>
              )}
              <Character look={member.look} style={style} pose={pose} expression={expression} frame={frame + a.x * 50} walking={stillWalking} behind={a.behind} height={charH} facing={facing} />
              {held.map((p, i) => (
                <g key={i} transform={`translate(${hp.x * facing} ${hp.y - p.size * 0.15})`}>
                  <Prop kind={p.kind} style={style} frame={frame} size={p.size} productSrc={script.productImage ? src(script.productImage) : undefined} />
                </g>
              ))}
              {sc.thought?.of === a.id && (
                <g transform={`translate(${(x > W * 0.55 ? -1 : 1) * charH * 0.42} ${-charH * 1.12}) scale(${spring({ frame: frame - 6, fps, config: { damping: 11 } })})`}>
                  <Thought style={style} size={charH * 0.42}>
                    <Prop kind={sc.thought.prop} style={style} frame={frame} size={charH * 0.28} productSrc={script.productImage ? src(script.productImage) : undefined} />
                  </Thought>
                </g>
              )}
            </g>
          );
        })}
        {sc.props
          .filter((p) => !p.inHand)
          .map((p, i) => {
            const appear = spring({ frame: frame - Math.round((p.appearAt ?? 0) * d), fps, config: { damping: 12 } });
            return (
              <g key={i} transform={`translate(${p.x * W} ${p.y * H}) scale(${appear})`}>
                <Prop kind={p.kind} style={style} frame={frame} size={p.size} productSrc={script.productImage ? src(script.productImage) : undefined} />
              </g>
            );
          })}
      </g>
    </svg>
  );
};

/** Style finish: borders, arches, lamps, textures, vignette. Drawn over every shot. */
const StyleFinish: React.FC<{ style: ToonStyle; W: number; H: number }> = ({ style, W, H }) => {
  const frame = useCurrentFrame();
  const pal = style.palette;
  const b = Math.min(W, H) * 0.035;
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", inset: 0 }}>
      <defs>
        <pattern id="texPat" width={256} height={256} patternUnits="userSpaceOnUse" patternTransform={style.texture === "grain" ? `translate(${(frame * 37) % 256} ${(frame * 59) % 256})` : undefined}>
          <image href={staticFile(`textures/${style.texture === "grain" ? "grain" : style.texture === "canvas" ? "canvas" : "paper"}.png`)} width={256} height={256} />
        </pattern>
        <radialGradient id="vig" cx="50%" cy="45%" r="75%">
          <stop offset="60%" stopColor="#000" stopOpacity={0} />
          <stop offset="100%" stopColor="#000" stopOpacity={style.id === "diorama" ? 0.65 : 0.35} />
        </radialGradient>
      </defs>
      {style.texture !== "none" && style.texture !== "dither" && <rect width={W} height={H} fill="url(#texPat)" opacity={style.texture === "grain" ? 0.08 : 0.12} style={{ mixBlendMode: "multiply" }} />}
      <rect width={W} height={H} fill="url(#vig)" />
      {style.frame === "folk-border" && (
        <g>
          <rect x={b / 2} y={b / 2} width={W - b} height={H - b} fill="none" stroke={pal.accent} strokeWidth={b} />
          <rect x={b * 1.15} y={b * 1.15} width={W - b * 2.3} height={H - b * 2.3} fill="none" stroke={pal.gold} strokeWidth={b * 0.25} />
          {Array.from({ length: Math.round((W + H) / (b * 1.4)) }, (_, i) => {
            const per = 2 * (W + H);
            const p = (i * b * 2.8) % per;
            const [x, y] = p < W ? [p, b / 2] : p < W + H ? [W - b / 2, p - W] : p < 2 * W + H ? [W - (p - W - H), H - b / 2] : [b / 2, H - (p - 2 * W - H)];
            return <circle key={i} cx={x} cy={y} r={b * 0.18} fill={pal.gold} />;
          })}
        </g>
      )}
      {style.frame === "arch" && (
        <g>
          <path d={`M0 0 H${W} V${H} H0 Z M${W * 0.08} ${H} V${H * 0.32} Q${W * 0.08} ${H * 0.08} ${W / 2} ${H * 0.06} Q${W * 0.92} ${H * 0.08} ${W * 0.92} ${H * 0.32} V${H} Z`} fill={shade2(pal.wall)} fillRule="evenodd" />
          <path d={`M${W * 0.08} ${H} V${H * 0.32} Q${W * 0.08} ${H * 0.08} ${W / 2} ${H * 0.06} Q${W * 0.92} ${H * 0.08} ${W * 0.92} ${H * 0.32} V${H}`} fill="none" stroke={pal.gold} strokeWidth={b * 0.35} />
          {[0.04, 0.96].map((x) => (
            <g key={x}>
              <circle cx={W * x} cy={H * 0.62} r={W * 0.09} fill="url(#lampGlowF)" opacity={0.7 + 0.3 * Math.sin(frame / 6 + x * 10)} />
              <ellipse cx={W * x} cy={H * 0.62 - Math.sin(frame / 4 + x * 9) * 3} rx={9} ry={20} fill="#FFD27A" />
            </g>
          ))}
          <defs>
            <radialGradient id="lampGlowF">
              <stop offset="0" stopColor="#FFC060" stopOpacity={0.9} />
              <stop offset="1" stopColor="#FFC060" stopOpacity={0} />
            </radialGradient>
          </defs>
          {Array.from({ length: 18 }, (_, i) => (
            <circle key={i} cx={W * (0.1 + seeded(i) * 0.8)} cy={(H * seeded(i + 30) - frame * (0.6 + seeded(i + 2))) % H + (H * seeded(i + 30) - frame * (0.6 + seeded(i + 2)) < 0 ? H : 0)} r={2 + seeded(i + 7) * 3} fill="#FFE6A8" opacity={0.5} />
          ))}
        </g>
      )}
    </svg>
  );
};
const shade2 = (c: string) => c;

/** Style-specific captions, highlighted word-by-word with the voice. */
const ToonCaption: React.FC<{ shot: ToonShot; style: ToonStyle; W: number; H: number; words: { start: number }[] }> = ({ shot, style, W, H, words }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const c = style.caption;
  const text = [shot.caption.top, shot.caption.punch].filter(Boolean).join(" ");
  const tokens = text.split(/\s+/).filter(Boolean);
  const punchStart = shot.caption.top.split(/\s+/).filter(Boolean).length;
  const timeOf = (i: number) => words[Math.min(words.length - 1, Math.floor((i / tokens.length) * words.length))]?.start ?? i * 0.3;
  const tNow = frame / fps;
  const shown = tokens.filter((_, i) => timeOf(i) <= tNow + 0.08);
  const pop = spring({ frame, fps, config: { damping: 16, stiffness: 260 } });
  const size = c.size * (W > H ? 0.85 : 1);
  const top = W > H ? (c.band === "upper" ? H * 0.07 : H * 0.8) : H * 0.11;
  return (
    <div style={{ position: "absolute", left: W * 0.08, right: W * 0.08, top, textAlign: "center", transform: `scale(${0.92 + pop * 0.08})` }}>
      <span
        style={{
          fontFamily: c.font === "Georgia" ? "Georgia, 'Noto Serif Devanagari', serif" : "Inter, 'Noto Sans Devanagari', sans-serif",
          fontWeight: 800,
          fontSize: size,
          lineHeight: 1.18,
          color: c.color,
          WebkitTextStroke: c.backing ? undefined : `${Math.round(size / 12)}px ${c.stroke}`,
          paintOrder: "stroke fill",
          background: c.backing ? "rgba(10,8,20,0.62)" : undefined,
          padding: c.backing ? "8px 22px" : undefined,
          borderRadius: c.backing ? 16 : undefined,
          boxDecorationBreak: "clone",
          WebkitBoxDecorationBreak: "clone",
          textShadow: c.backing ? undefined : "0 6px 18px rgba(0,0,0,0.45)",
        }}
      >
        {shown.map((w, i) => (
          <span key={i} style={{ color: i >= punchStart ? c.emphasis : c.color }}>
            {w}{" "}
          </span>
        ))}
      </span>
    </div>
  );
};

export const ToonReel: React.FC<ToonReelProps> = ({ timeline, assetBase, stageOnly, pixelSource }) => {
  const { width: W, height: H } = useVideoConfig();
  if (!timeline) return null;
  const script = timeline.script;
  const style = TOON_STYLES[script.style] ?? TOON_STYLES.chibi;
  const src = (p: string) => (/^https?:/.test(p) ? p : assetBase ? `${assetBase}/${p}` : staticFile(p));
  return (
    <AbsoluteFill style={{ backgroundColor: style.palette.ink }}>
      {pixelSource && (
        // pass 2: lossless low-res frames scaled up with hard pixel edges
        <PixelFrames dir={src(pixelSource)} W={W} H={H} total={timeline.totalFrames} />
      )}
      {!stageOnly && timeline.audio && <Audio src={src(timeline.audio)} />}
      {!stageOnly && script.music && <Audio src={staticFile(script.music)} volume={0.14} loop />}
      {timeline.shots.map((t, i) => {
        const shot = script.shots[i]!;
        const last = i === timeline.shots.length - 1;
        return (
          <Sequence key={i} from={t.from} durationInFrames={t.frames} name={`${i + 1}. ${shot.scene.kind}`}>
            {!pixelSource && (
              <PunchIn>
                <ShotStage shot={shot} script={script} style={style} W={W} H={H} src={src} />
              </PunchIn>
            )}
            {stageOnly ? null : (
              <>
                {style.id === "bhakti" ? <BhaktiBorder W={W} H={H} /> : <StyleFinish style={style} W={W} H={H} />}
                {style.id === "bhakti" ? (
                  <BhaktiCaption vo={shot.vo} emphasis={shot.caption.punch} words={t.words} W={W} H={H} />
                ) : (
                  shot.scene.kind !== "kinetic" && <ToonCaption shot={shot} style={style} W={W} H={H} words={t.words} />
                )}
              </>
            )}
            {!stageOnly && last && script.keyword && <CtaChip keyword={script.keyword} disclaimer={script.disclaimer} style={style} W={W} H={H} />}
            {!stageOnly && t.audio && <Audio src={src(t.audio)} />}
            {!stageOnly && shot.sfx !== "none" && i > 0 && <Audio src={staticFile(`sfx/${shot.sfx ?? "whoosh"}.mp3`)} volume={0.3} />}
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};

/** Remotion pads frame numbers to the digits of the last frame index. */
const PixelFrames: React.FC<{ dir: string; W: number; H: number; total: number }> = ({ dir, W, H, total }) => {
  const f = useCurrentFrame();
  return <Img src={`${dir}/frame-${String(f).padStart(String(total - 1).length, "0")}.png`} style={{ position: "absolute", inset: 0, width: W, height: H, imageRendering: "pixelated" }} />;
};

const PunchIn: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const f = useCurrentFrame();
  const s = interpolate(f, [0, 6], [1.08, 1], { extrapolateRight: "clamp" });
  return <AbsoluteFill style={{ transform: `scale(${s})` }}>{children}</AbsoluteFill>;
};

const CtaChip: React.FC<{ keyword: string; disclaimer?: string; style: ToonStyle; W: number; H: number }> = ({ keyword, disclaimer, style, W, H }) => {
  const f = useCurrentFrame();
  const s = spring({ frame: f - 4, fps: 30, config: { damping: 11 } });
  return (
    <>
      <div style={{ position: "absolute", left: 0, right: 0, top: H * (W > H ? 0.45 : 0.5), display: "flex", justifyContent: "center", transform: `scale(${s})` }}>
        <div style={{ background: style.palette.paper, color: style.palette.ink, fontFamily: "Inter", fontWeight: 900, fontSize: 60, padding: "16px 40px", borderRadius: 999, border: `5px solid ${style.palette.ink}`, boxShadow: "0 10px 30px rgba(0,0,0,0.4)" }}>
          Comment <span style={{ color: style.palette.accent }}>{keyword}</span>
        </div>
      </div>
      {disclaimer && <div style={{ position: "absolute", left: W * 0.1, right: W * 0.1, bottom: H * 0.06, textAlign: "center", fontFamily: "Inter", fontSize: 26, color: "rgba(255,255,255,0.85)", background: "rgba(0,0,0,0.45)", borderRadius: 12, padding: "8px 14px" }}>{disclaimer}</div>}
    </>
  );
};

export const calculateToonMetadata: CalculateMetadataFunction<ToonReelProps> = async ({ props }) => {
  const timeline = props.timeline ?? ((await (await fetch(staticFile(`reels/${props.reelId}/timeline.json`))).json()) as ToonTimeline);
  const { width, height } = ASPECT_SIZE[timeline.script.aspect] ?? ASPECT_SIZE["9:16"];
  return { durationInFrames: Math.max(1, timeline.totalFrames), fps: timeline.fps, width, height, props: { ...props, timeline } };
};
void asset;
