import { useThree } from "@react-three/fiber";
import { ThreeCanvas } from "@remotion/three";
import katex from "katex";
import "katex/dist/katex.min.css";
import { useEffect, useMemo } from "react";
import { AbsoluteFill, Audio, interpolate, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig, type CalculateMetadataFunction } from "remotion";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { loadFonts } from "../lib/fonts";
import { buildTimeline, valueAt, type Timeline } from "./anim";
import type { JeeScript, Overlay, Vec3 } from "./types";
import { Studio, THEMES, WorldObject } from "./World";

loadFonts();

export type JeeTimeline = {
  script: JeeScript;
  fps: number;
  audio?: string | null;
  shots: { from: number; frames: number; audio: string | null; words: { text: string; start: number; end: number }[]; hold?: number }[];
  totalFrames: number;
};
export type JeeReelProps = { reelId: string; timeline?: JeeTimeline; assetBase?: string };

const SIZE = { "9:16": { width: 1080, height: 1920 }, "16:9": { width: 1920, height: 1080 }, "1:1": { width: 1080, height: 1080 } } as const;

/** "text with $x^2$ inline maths" -> HTML */
export function mathHtml(s: string, display = false): string {
  return s
    .split(/(\$[^$]+\$)/g)
    .map((part) => {
      if (part.startsWith("$") && part.endsWith("$") && part.length > 2) {
        try {
          return katex.renderToString(part.slice(1, -1), { throwOnError: false, displayMode: display, output: "html" });
        } catch {
          return part;
        }
      }
      return part.replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" })[c]!);
    })
    .join("");
}
const Math_: React.FC<{ s: string; display?: boolean; style?: React.CSSProperties }> = ({ s, display, style }) => <span style={style} dangerouslySetInnerHTML={{ __html: mathHtml(s, display) }} />;

// ------------------------------------------------------------------ 3D
/**
 * Studio reflections, generated ONCE per render tab. drei's <Environment> was re-rendering its
 * cube map on every frame here, which made each frame ~4x slower on CPU-only servers.
 */
const envCache = new WeakMap<THREE.WebGLRenderer, THREE.Texture>();
const EnvOnce: React.FC = () => {
  const { gl, scene } = useThree();
  let tex = envCache.get(gl);
  if (!tex) {
    const pm = new THREE.PMREMGenerator(gl);
    tex = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
    envCache.set(gl, tex);
  }
  if (scene.environment !== tex) {
    scene.environment = tex;
    scene.environmentIntensity = 0.85;
  }
  return null;
};

const CameraRig: React.FC<{ tl: Timeline; frame: number }> = ({ tl, frame }) => {
  const { camera } = useThree();
  const pos = valueAt(tl, "camera", "position", frame, [0, 1.6, 6]) as Vec3;
  const look = valueAt(tl, "camera", "lookAt", frame, [0, 1, 0]) as Vec3;
  const fov = valueAt(tl, "camera", "fov", frame, 38) as number;
  useEffect(() => {
    camera.position.set(...pos);
    (camera as THREE.PerspectiveCamera).fov = fov;
    camera.lookAt(new THREE.Vector3(...look));
    (camera as THREE.PerspectiveCamera).updateProjectionMatrix();
  });
  return null;
};

const Scene3D: React.FC<{ script: JeeScript; tl: Timeline }> = ({ script, tl }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const theme = THEMES[script.theme ?? "studio-dark"];
  const posOf = (id: string) => {
    const o = script.world.find((w) => w.id === id);
    if (!o) return null;
    return valueAt(tl, id, "position", frame, o.position ?? [0, 0, 0]) as Vec3;
  };
  return (
    <ThreeCanvas
      width={width}
      height={height}
      shadows
      dpr={1}
      gl={{ antialias: true, preserveDrawingBuffer: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
      camera={{ fov: 38, position: [0, 1.6, 6], near: 0.05, far: 80 }}
    >
      <color attach="background" args={[theme.bg]} />
      <fog attach="fog" args={[theme.fog, 14, 40]} />
      <CameraRig tl={tl} frame={frame} />
      <hemisphereLight args={["#ffffff", theme.floor, 0.5]} />
      <directionalLight position={[3, 6, 4]} intensity={2.2} color={theme.key} castShadow shadow-mapSize={[1024, 1024]} shadow-radius={6} shadow-camera-left={-5} shadow-camera-right={5} shadow-camera-top={5} shadow-camera-bottom={-5} shadow-bias={-0.0005} />
      <directionalLight position={[-4, 3, 2]} intensity={0.6} color={theme.fill} />
      <directionalLight position={[0, 4, -5]} intensity={0.9} color={theme.rim} />
      {/* coloured rim lights: cool from the back-left, warm from the back-right */}
      <spotLight position={[-5, 3, -3]} angle={0.6} penumbra={0.8} intensity={30} distance={14} color="#4ad0ff" />
      <spotLight position={[5, 3, -3]} angle={0.6} penumbra={0.8} intensity={30} distance={14} color="#ff9a4a" />
      <EnvOnce />
      <Studio theme={script.theme ?? "studio-dark"} />
      {script.world.map((o) => (
        <WorldObject key={o.id} o={o} tl={tl} frame={frame} posOf={posOf} />
      ))}
    </ThreeCanvas>
  );
};

// ------------------------------------------------------------------ overlays
const FONT = "Inter, 'Noto Sans Devanagari', sans-serif";
const SERIF = "'Times New Roman', 'Noto Serif', serif";

const QuestionCard: React.FC<{ script: JeeScript; compact?: boolean; showAnswer?: number; W: number; H: number }> = ({ script, compact, showAnswer = 0, W, H }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame: f, fps, config: { damping: 16 } });
  const q = script.question;
  const ans = q.answer.toLowerCase().replace(/[()]/g, "");
  return (
    <div style={{ position: "absolute", left: W * 0.05, right: W * 0.05, top: H * (compact ? 0.075 : 0.1), transform: `translateY(${(1 - pop) * -30}px)`, opacity: pop }}>
      <div style={{ display: "flex", gap: 12, marginBottom: 14, alignItems: "center" }}>
        <span style={{ background: "#ffcc33", color: "#111", fontFamily: FONT, fontWeight: 800, fontSize: 28, padding: "6px 16px", borderRadius: 10 }}>{q.source}</span>
        <span style={{ color: "#9fb4ff", fontFamily: FONT, fontWeight: 700, fontSize: 26, textTransform: "uppercase", letterSpacing: 2 }}>{q.subject}</span>
      </div>
      <div style={{ background: "rgba(16,18,24,0.82)", border: "2px solid rgba(255,255,255,0.12)", borderRadius: 28, padding: compact ? "22px 28px" : "30px 34px", boxShadow: "0 20px 60px rgba(0,0,0,0.45)" }}>
        <div style={{ color: "#fff", fontFamily: FONT, fontSize: compact ? 34 : 40, lineHeight: 1.35, fontWeight: 500 }}>
          <Math_ s={q.text} />
        </div>
        {q.options.length > 0 && (
          <div style={{ display: "grid", gridTemplateColumns: q.options.every((o) => o.length < 18) ? "1fr 1fr" : "1fr", gap: 12, marginTop: 22 }}>
            {q.options.map((o, i) => {
              const letter = "abcd"[i]!;
              const right = showAnswer > 0 && letter === ans;
              const wrong = showAnswer > 0 && letter !== ans;
              return (
                <div key={i} style={{ display: "flex", gap: 14, alignItems: "center", padding: "12px 18px", borderRadius: 16, background: right ? `rgba(60,200,110,${0.25 + 0.5 * showAnswer})` : "rgba(255,255,255,0.06)", border: `2px solid ${right ? "#3cc86e" : "rgba(255,255,255,0.1)"}`, opacity: wrong ? 1 - 0.55 * showAnswer : 1, transform: right ? `scale(${1 + 0.04 * showAnswer})` : undefined }}>
                  <span style={{ width: 42, height: 42, borderRadius: 21, background: right ? "#3cc86e" : "rgba(255,255,255,0.12)", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: FONT, fontWeight: 800, fontSize: 24, flexShrink: 0 }}>{right ? "✓" : letter.toUpperCase()}</span>
                  <span style={{ color: "#fff", fontFamily: FONT, fontSize: 32 }}>
                    <Math_ s={o} />
                  </span>
                </div>
              );
            })}
          </div>
        )}
        {q.options.length === 0 && showAnswer > 0 && (
          <div style={{ marginTop: 20, fontFamily: FONT, fontWeight: 800, fontSize: 44, color: "#3cc86e", opacity: showAnswer }}>
            Answer = <Math_ s={q.answer.includes("$") || /[a-z]{3,}\s/i.test(q.answer) ? q.answer : `$${q.answer}$`} />
          </div>
        )}
      </div>
    </div>
  );
};

const Timer: React.FC<{ seconds: number; W: number; H: number }> = ({ seconds, W, H }) => {
  const f = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const start = Math.max(0, durationInFrames - seconds * fps - 2);
  const t = Math.max(0, (f - start) / fps);
  const left = Math.max(0, Math.ceil(seconds - t));
  const p = Math.min(1, t / seconds);
  const urgent = left <= 3;
  const R = 110;
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: H * 0.6, display: "flex", flexDirection: "column", alignItems: "center", gap: 18 }}>
      <svg width={R * 2 + 40} height={R * 2 + 40} viewBox={`0 0 ${R * 2 + 40} ${R * 2 + 40}`} style={{ transform: `scale(${urgent ? 1 + 0.06 * Math.abs(Math.sin(t * Math.PI)) : 1})` }}>
        <circle cx={R + 20} cy={R + 20} r={R} fill="rgba(10,12,16,0.8)" stroke="rgba(255,255,255,0.15)" strokeWidth={14} />
        <circle cx={R + 20} cy={R + 20} r={R} fill="none" stroke={urgent ? "#ff4a4a" : "#ffcc33"} strokeWidth={14} strokeLinecap="round" pathLength={1} strokeDasharray="1" strokeDashoffset={p} transform={`rotate(-90 ${R + 20} ${R + 20})`} />
        <text x={R + 20} y={R + 52} textAnchor="middle" fontFamily="Anton, Inter" fontSize={110} fill={urgent ? "#ff4a4a" : "#fff"}>{left}</text>
      </svg>
      <div style={{ fontFamily: FONT, fontWeight: 800, fontSize: 40, color: "#fff", textShadow: "0 4px 18px rgba(0,0,0,0.6)" }}>{left > 0 ? "Pause karo, solve karo!" : "Time up!"}</div>
    </div>
  );
};

const Formula: React.FC<{ lines: string[]; at?: "top" | "middle" | "bottom"; W: number; H: number }> = ({ lines, at = "top", W, H }) => {
  const f = useCurrentFrame();
  const { durationInFrames, fps } = useVideoConfig();
  const per = Math.max(8, Math.floor((durationInFrames * 0.75) / Math.max(1, lines.length)));
  const top = at === "top" ? H * 0.075 : at === "middle" ? H * 0.38 : H * 0.62;
  return (
    <div style={{ position: "absolute", left: W * 0.06, right: W * 0.06, top, display: "flex", flexDirection: "column", alignItems: "center", gap: 18 }}>
      {lines.map((l, i) => {
        const s = spring({ frame: f - i * per, fps, config: { damping: 15 } });
        if (s <= 0.01) return null;
        const last = i === lines.length - 1;
        return (
          <div key={i} style={{ opacity: s, transform: `translateY(${(1 - s) * 20}px) scale(${0.94 + 0.06 * s})`, background: last ? "rgba(255,204,51,0.16)" : "rgba(12,14,20,0.62)", border: last ? "2px solid rgba(255,204,51,0.7)" : "2px solid transparent", borderRadius: 18, padding: "10px 26px", color: "#fff", fontSize: 50 }}>
            <Math_ s={l.includes("$") ? l : `$${l}$`} />
          </div>
        );
      })}
    </div>
  );
};

const Title: React.FC<{ small?: string; main: string; W: number; H: number }> = ({ small, main, W, H }) => (
  <div style={{ position: "absolute", left: W * 0.05, right: W * 0.05, top: H * 0.06, textAlign: "center" }}>
    {small && <div style={{ fontFamily: SERIF, fontVariant: "small-caps", letterSpacing: 2, fontSize: 30, color: "#ffb36a" }}>{small}</div>}
    <div style={{ fontFamily: SERIF, fontSize: 54, color: "#fff", marginTop: 6, textShadow: "0 4px 16px rgba(0,0,0,0.5)" }}>
      <Math_ s={main} />
    </div>
  </div>
);

const Banner: React.FC<{ text: string; kind: "trap" | "stat"; W: number; H: number }> = ({ text, kind, W, H }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: f - 2, fps, config: { damping: 10, stiffness: 180 } });
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: H * (kind === "trap" ? 0.5 : 0.08), display: "flex", justifyContent: "center", transform: `scale(${s}) rotate(${kind === "trap" ? -2 : 0}deg)` }}>
      <div style={{ background: kind === "trap" ? "#ff3b3b" : "#111", color: kind === "trap" ? "#fff" : "#ffcc33", fontFamily: FONT, fontWeight: 900, fontSize: 48, padding: "14px 30px", borderRadius: 16, border: kind === "stat" ? "3px solid #ffcc33" : undefined, boxShadow: "0 14px 40px rgba(0,0,0,0.45)", maxWidth: W * 0.9, textAlign: "center" }}>
        {text}
      </div>
    </div>
  );
};

const Cta: React.FC<{ script: JeeScript; W: number; H: number }> = ({ script, W, H }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: f - 3, fps, config: { damping: 12 } });
  const pulse = 1 + 0.04 * Math.sin(f / 5);
  return (
    <AbsoluteFill style={{ background: `rgba(8,10,14,${0.55 * s})`, alignItems: "center", justifyContent: "center", gap: 34 }}>
      <div style={{ transform: `scale(${s * pulse})`, background: "linear-gradient(135deg,#ffcc33,#ff8a3a)", color: "#111", fontFamily: FONT, fontWeight: 900, fontSize: 72, padding: "26px 54px", borderRadius: 999, boxShadow: "0 20px 60px rgba(255,160,50,0.45)" }}>
        Comment “{script.cta.keyword}”
      </div>
      <div style={{ opacity: s, color: "#fff", fontFamily: FONT, fontWeight: 700, fontSize: 40, textAlign: "center", maxWidth: W * 0.84, lineHeight: 1.35, whiteSpace: "pre-line" }}>{script.cta.text}</div>
      <div style={{ opacity: s, display: "flex", gap: 16, alignItems: "center", color: "#ffcc33", fontFamily: FONT, fontWeight: 800, fontSize: 38 }}>
        <span style={{ border: "3px solid #ffcc33", borderRadius: 14, padding: "8px 20px" }}>🔗 Link in bio</span>
        <span>{script.cta.handle}</span>
      </div>
      <div style={{ position: "absolute", bottom: H * 0.06, color: "rgba(255,255,255,0.55)", fontFamily: FONT, fontSize: 26 }}>{script.question.source}</div>
    </AbsoluteFill>
  );
};

/** Hinglish subtitle with the punch word highlighted, revealed with the voice (reference style). */
const Subtitle: React.FC<{ top: string; punch: string; words: { start: number }[]; W: number; H: number }> = ({ top, punch, words, W, H }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const toks = [top, punch].filter(Boolean).join(" ").split(/\s+/).filter(Boolean);
  const pStart = top.split(/\s+/).filter(Boolean).length;
  const now = f / fps;
  const timeOf = (i: number) => words[Math.min(words.length - 1, Math.floor((i / toks.length) * words.length))]?.start ?? i * 0.3;
  return (
    <div style={{ position: "absolute", left: W * 0.05, right: W * 0.05, top: H * 0.735, textAlign: "center", lineHeight: 1.45 }}>
      {toks.map((w, i) => {
        const on = timeOf(i) <= now + 0.05;
        const hot = i >= pStart;
        return (
          <span key={i} style={{ fontFamily: FONT, fontWeight: 900, fontSize: 54, color: hot ? "#111" : "#fff", background: hot && on ? "#ffcc33" : undefined, padding: hot ? "2px 10px" : undefined, borderRadius: 8, marginRight: 10, opacity: on ? 1 : 0.0, textShadow: hot ? undefined : "0 3px 12px rgba(0,0,0,0.7)", WebkitTextStroke: hot ? undefined : "1.5px rgba(0,0,0,0.6)" }}>
            {w}
          </span>
        );
      })}
    </div>
  );
};

const ShotOverlays: React.FC<{ overlays: Overlay[]; script: JeeScript; W: number; H: number; answerShown: boolean }> = ({ overlays, script, W, H, answerShown }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const answerAnim = spring({ frame: f - 4, fps, config: { damping: 14 } });
  return (
    <>
      {overlays.map((o, i) => {
        switch (o.kind) {
          case "title":
            return <Title key={i} small={o.small} main={o.main} W={W} H={H} />;
          case "question":
            return <QuestionCard key={i} script={script} compact={o.compact} showAnswer={answerShown ? 1 : 0} W={W} H={H} />;
          case "timer":
            return <Timer key={i} seconds={o.seconds} W={W} H={H} />;
          case "formula":
            return <Formula key={i} lines={o.lines} at={o.at} W={W} H={H} />;
          case "answer":
            return <QuestionCard key={i} script={script} compact showAnswer={answerAnim} W={W} H={H} />;
          case "trap":
            return <Banner key={i} text={o.text} kind="trap" W={W} H={H} />;
          case "stat":
            return <Banner key={i} text={o.text} kind="stat" W={W} H={H} />;
          case "cta":
            return <Cta key={i} script={script} W={W} H={H} />;
          default:
            return null;
        }
      })}
    </>
  );
};

export const JeeReel: React.FC<JeeReelProps> = ({ timeline, assetBase }) => {
  const { width: W, height: H, fps } = useVideoConfig();
  const tl = useMemo(() => (timeline ? buildTimeline(timeline.script, timeline.shots, fps) : new Map()), [timeline, fps]);
  if (!timeline) return null;
  const script = timeline.script;
  const src = (p: string) => (/^https?:/.test(p) ? p : assetBase ? `${assetBase}/${p}` : staticFile(p));
  const answerAt = script.shots.findIndex((s) => s.overlays?.some((o) => o.kind === "answer"));
  return (
    <AbsoluteFill style={{ background: THEMES[script.theme ?? "studio-dark"].bg }}>
      <Scene3D script={script} tl={tl} />
      {/* account watermark, top centre, on every frame (like the reference reels) */}
      {script.cta.handle && (
        <div style={{ position: "absolute", top: H * 0.022, left: 0, right: 0, textAlign: "center", fontFamily: "Inter, sans-serif", fontWeight: 700, fontSize: 26, letterSpacing: 1.5, color: "rgba(255,255,255,0.72)", textShadow: "0 2px 8px rgba(0,0,0,0.55)", zIndex: 5 }}>
          {script.cta.handle}
        </div>
      )}
      {/* soft vignette like a studio lens */}
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.42) 100%)", pointerEvents: "none" }} />
      {timeline.audio && <Audio src={src(timeline.audio)} />}
      {/* music bed under the voice (a little louder in the timer, when nobody speaks) */}
      <Audio
        src={staticFile(script.music ?? "music/jee-pulse.mp3")}
        loop
        volume={(f) => {
          const i = timeline.shots.findIndex((t) => f >= t.from && f < t.from + t.frames);
          const t = timeline.shots[i];
          const inHold = t && t.hold ? f >= t.from + t.frames - t.hold * fps : false;
          const fadeOut = Math.min(1, (timeline.totalFrames - f) / 20);
          return (inHold ? 0.2 : 0.09) * Math.max(0, fadeOut);
        }}
      />
      {timeline.shots.map((t, i) => {
        const shot = script.shots[i]!;
        const overlays = shot.overlays ?? [];
        const hideSub = overlays.some((o) => o.kind === "cta" || o.kind === "timer");
        return (
          <Sequence key={i} from={t.from} durationInFrames={t.frames} name={`${i + 1}. ${overlays.map((o) => o.kind).join("+") || "scene"}`}>
            <ShotOverlays overlays={overlays} script={script} W={W} H={H} answerShown={answerAt >= 0 && i > answerAt} />
            {!hideSub && <Subtitle top={shot.caption.top} punch={shot.caption.punch} words={t.words} W={W} H={H} />}
            {overlays.some((o) => o.kind === "timer") &&
              Array.from({ length: Math.round((t.hold ?? shot.hold ?? 0)) }, (_, k) => (
                <Sequence key={k} from={Math.max(0, t.frames - Math.round((t.hold ?? shot.hold ?? 0) * fps) + k * fps)} durationInFrames={fps}>
                  <Audio src={staticFile("sfx/tick.mp3")} volume={0.55} />
                </Sequence>
              ))}
            {overlays.some((o) => o.kind === "timer") && (t.hold ?? shot.hold ?? 0) > 0 && (
              <Sequence from={Math.max(0, t.frames - Math.round((t.hold ?? shot.hold ?? 0) * fps))}>
                <Audio src={staticFile("music/jee-tension.mp3")} volume={0.35} />
              </Sequence>
            )}
            {/* a whoosh on every cut, a pop when a formula or the answer lands */}
            {i > 0 && shot.sfx !== "none" && <Audio src={staticFile(`sfx/${shot.sfx && shot.sfx !== "tick" ? shot.sfx : "whoosh"}.mp3`)} volume={0.16} />}
            {overlays.some((o) => o.kind === "formula" || o.kind === "answer") && (
              <Sequence from={8}>
                <Audio src={staticFile(overlays.some((o) => o.kind === "answer") ? "sfx/ding.mp3" : "sfx/pop.mp3")} volume={0.22} />
              </Sequence>
            )}
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};

export const calculateJeeMetadata: CalculateMetadataFunction<JeeReelProps> = async ({ props }) => {
  const timeline = props.timeline ?? ((await (await fetch(staticFile(`reels/${props.reelId}/timeline.json`))).json()) as JeeTimeline);
  const { width, height } = SIZE[timeline.script.aspect] ?? SIZE["9:16"];
  return { durationInFrames: Math.max(1, timeline.totalFrames), fps: timeline.fps, width, height, props: { ...props, timeline } };
};

void interpolate;
