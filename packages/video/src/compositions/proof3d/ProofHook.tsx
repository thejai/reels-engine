import { Environment, Lightformer } from "@react-three/drei";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, Audio, Easing, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { loadFonts } from "../../lib/fonts";
import { CameraRig } from "../../three/CameraRig";
import { DiningSet } from "../../three/DiningSet";
import { Papa } from "../../three/Papa";
import { ReelCaption, type CaptionCue } from "../../three/ReelCaption";
import words from "../../../public/audio/proof-hook.words.json";

loadFonts();

export const PROOF_AUDIO_DELAY = 8; // frames of silence before the voice starts
const at = (wordIndex: number) => PROOF_AUDIO_DELAY + Math.round((words.words[wordIndex]?.start ?? 0) * 30);

const CUES: CaptionCue[] = [
  { from: at(0), top: "Papa roz 4 baje", punch: "So jaate the", punchAt: at(4), color: "orange" },
  { from: at(7), top: "Humne socha", punch: "Budhapa hai", punchAt: at(9), color: "yellow" },
];

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

export const ProofHook: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();

  // first doze-off, a jolt awake at JOLT, then a deeper doze
  const JOLT = 50;
  const jolt = spring({ frame: frame - JOLT, fps, config: { damping: 9, stiffness: 260 } });
  const doze1 = interpolate(frame, [0, JOLT], [0.05, 0.42], { ...clamp, easing: Easing.in(Easing.quad) });
  const doze2 = interpolate(frame, [JOLT + 18, 150], [0, 0.5], { ...clamp, easing: Easing.inOut(Easing.quad) });
  const headPitch = frame < JOLT ? doze1 : doze1 * (1 - jolt) - 0.08 * Math.sin(Math.min(1, jolt) * Math.PI) + doze2;
  const eyesClosed =
    frame < JOLT
      ? interpolate(frame, [0, 20, 30, 34, JOLT], [0.35, 0.7, 0.85, 0.55, 1], clamp)
      : Math.max(0, 1 - jolt * 1.2) + interpolate(frame, [JOLT + 16, 120], [0, 1], clamp);
  const headRoll = frame < JOLT ? doze1 * 0.2 : doze2 * 0.35;

  // camera: slow push-in, with a small kick on the jolt
  const push = interpolate(frame, [0, 150], [0, 1], { ...clamp, easing: Easing.inOut(Easing.sin) });
  const kick = frame >= JOLT ? Math.sin((frame - JOLT) * 1.9) * Math.exp(-(frame - JOLT) / 6) * 0.03 : 0;
  const camPos: [number, number, number] = [
    interpolate(push, [0, 1], [-0.35, 0.12]) + kick,
    interpolate(push, [0, 1], [1.62, 1.72]),
    interpolate(push, [0, 1], [3.4, 2.5]),
  ];
  const camTarget: [number, number, number] = [0, interpolate(push, [0, 1], [1.45, 1.55]), 0.1];

  return (
    <AbsoluteFill style={{ backgroundColor: "#140a06" }}>
      <ThreeCanvas width={width} height={height} shadows gl={{ antialias: true, preserveDrawingBuffer: true }}>
        <color attach="background" args={["#1a0d08"]} />
        <fog attach="fog" args={["#1a0d08", 4.5, 9]} />
        <CameraRig position={camPos} target={camTarget} fov={34} />
        <hemisphereLight args={["#ffe2c4", "#3a1e12", 0.55]} />
        <directionalLight
          position={[-2.2, 3.4, 3]}
          intensity={2.6}
          color="#ffd6a8"
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-3}
          shadow-camera-right={3}
          shadow-camera-top={3}
          shadow-camera-bottom={-3}
          shadow-bias={-0.0004}
        />
        <pointLight position={[1.6, 2.4, -1.2]} intensity={6} color="#ff9a4a" distance={6} />
        <pointLight position={[0, 1.9, 2.2]} intensity={1.6} color="#ffe6cc" distance={5} />
        {/* offline studio environment so steel and skin get reflections */}
        <Environment resolution={256} frames={1}>
          <Lightformer form="rect" intensity={3} color="#ffe0bc" position={[-3, 3, 3]} scale={[4, 3, 1]} />
          <Lightformer form="rect" intensity={2} color="#ff9a52" position={[3, 2, -2]} scale={[3, 3, 1]} />
          <Lightformer form="ring" intensity={1.5} color="#ffffff" position={[0, 4, 1]} scale={2} />
        </Environment>
        <DiningSet clock={{ hour: 4, minute: 0 }} />
        <Papa frame={frame} eyesClosed={Math.min(1, eyesClosed)} headPitch={headPitch} headRoll={headRoll} mood={-0.3} position={[0, 0, 0]} />
      </ThreeCanvas>
      {/* cinematic vignette */}
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.6) 100%)" }} />
      <ReelCaption cues={CUES} />
      <Audio src={staticFile("audio/proof-hook.mp3")} startFrom={0} volume={1} delayRenderTimeoutInMilliseconds={60000} />
    </AbsoluteFill>
  );
};
