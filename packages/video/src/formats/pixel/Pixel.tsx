import { asset } from "../../lib/asset";
import { useLayoutEffect, useRef } from "react";
import { AbsoluteFill, Img, spring, staticFile, useCurrentFrame } from "remotion";
import type { ScenePixel } from "../../engine/types";
import { seeded } from "../../lib/random";

/** Low-res canvas (135x240) scaled 8x with nearest-neighbour: real pixel art at 1080x1920. */
const W = 135;
const H = 240;

function useCanvas(draw: (c: CanvasRenderingContext2D) => void, deps: unknown[]) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const c = ref.current?.getContext("2d");
    if (!c) return;
    c.imageSmoothingEnabled = false;
    c.clearRect(0, 0, W, H);
    draw(c);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return ref;
}

const Px: React.FC<{ draw: (c: CanvasRenderingContext2D) => void; deps: unknown[] }> = ({ draw, deps }) => {
  const ref = useCanvas(draw, deps);
  return <canvas ref={ref} width={W} height={H} style={{ width: 1080, height: 1920, imageRendering: "pixelated", position: "absolute", inset: 0 }} />;
};

const rect = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, col: string) => {
  c.fillStyle = col;
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
};

/** Blood-vessel cross-section: layered tissue, red cells, yellow sugar blocks; mood sets flow and glow. */
function drawCutaway(c: CanvasRenderingContext2D, frame: number, level: number, mood: string) {
  rect(c, 0, 0, W, H, "#0c0a12");
  // tissue layers (skin, fat, muscle) both sides
  const layers = ["#f2b9a0", "#f6d38a", "#c7505a", "#8e2d3c"];
  layers.forEach((col, i) => {
    rect(c, 6 + i * 6, 20, 6, H - 40, col);
    rect(c, W - 12 - i * 6, 20, 6, H - 40, col);
  });
  // vessel lumen
  rect(c, 30, 20, W - 60, H - 40, mood === "crash" ? "#3a1420" : "#5a1424");
  rect(c, 30, 20, 2, H - 40, "#e6707a");
  rect(c, W - 32, 20, 2, H - 40, "#e6707a");
  const speed = mood === "rush" ? 2.2 : mood === "crash" ? 0.4 : 1;
  // red blood cells
  for (let i = 0; i < 40; i++) {
    const x = 34 + seeded(i) * (W - 72);
    const y = ((seeded(i + 50) * H + frame * speed * (1 + seeded(i + 3))) % (H - 40)) + 20;
    rect(c, x, y, 5, 3, "#d8323f");
    rect(c, x + 1, y + 1, 3, 1, "#8e1622");
  }
  // sugar blocks (count follows level)
  const n = Math.round(level * 34);
  for (let i = 0; i < n; i++) {
    const x = 36 + seeded(i + 200) * (W - 76);
    const y = ((seeded(i + 300) * H + frame * speed * 1.3) % (H - 40)) + 20;
    rect(c, x, y, 3, 3, (frame + i) % 10 < 5 ? "#ffe36b" : "#ffd23a");
  }
  // energy glow cells on the muscle layer
  const glow = mood === "crash" ? "#2a3a8a" : level > 0.7 ? "#ffef9a" : "#ffd36b";
  for (let i = 0; i < 8; i++) {
    if ((frame + i * 7) % 20 < (mood === "crash" ? 3 : 12)) rect(c, 18, 40 + i * 24, 3, 3, glow);
  }
}

function drawObject(c: CanvasRenderingContext2D, frame: number, object: string) {
  // wooden floor background like the reference
  for (let y = 0; y < H; y += 10) rect(c, 0, y, W, 10, y % 20 ? "#c99a5b" : "#bd8d50");
  for (let y = 0; y < H; y += 10) rect(c, ((y * 7) % W), y, 1, 10, "#9c7040");
  const cx = W / 2;
  if (object === "plate") {
    rect(c, cx - 40, 100, 80, 40, "#e9eef2");
    rect(c, cx - 34, 104, 68, 32, "#fbfcfd");
    rect(c, cx - 28, 110, 26, 14, "#e2b97a");
    rect(c, cx + 2, 108, 18, 10, "#e0a630");
    rect(c, cx + 6, 122, 16, 8, "#4f9a3c");
  } else if (object === "clock") {
    rect(c, cx - 30, 90, 60, 60, "#6b4630");
    rect(c, cx - 26, 94, 52, 52, "#f6efe2");
    const a = (frame / 6) % (Math.PI * 2);
    for (let r = 0; r < 20; r++) rect(c, cx + Math.sin(a) * r, 120 - Math.cos(a) * r, 2, 2, "#222");
    for (let r = 0; r < 14; r++) rect(c, cx + r * 0.7, 120 - r * 0.4, 2, 2, "#222");
  } else if (object === "glass") {
    rect(c, cx - 18, 90, 36, 60, "#cfe8ff");
    rect(c, cx - 16, 108, 32, 40, frame > 15 ? "#9a6ad8" : "#8fd0f5");
    for (let i = 0; i < 10; i++) rect(c, cx - 14 + seeded(i) * 28, 146 - ((frame * 2 + i * 9) % 38), 2, 2, "#ffffff");
  } else {
    // person: chunky feet like the toe reference
    rect(c, cx - 34, 150, 28, 50, "#f2b9a0");
    rect(c, cx + 6, 150, 28, 50, "#f2b9a0");
    for (let i = 0; i < 5; i++) {
      rect(c, cx - 34 + i * 6, 144 - (i === 0 ? 4 : 0), 5, 7, "#f6c7b0");
      rect(c, cx + 6 + i * 6, 144 - (i === 4 ? 4 : 0), 5, 7, "#f6c7b0");
    }
  }
}

export const PixelScene: React.FC<{ spec: ScenePixel }> = ({ spec }) => {
  const frame = useCurrentFrame();
  switch (spec.kind) {
    case "px-cutaway":
      return (
        <AbsoluteFill style={{ background: "#0c0a12" }}>
          <Px draw={(c) => drawCutaway(c, frame, spec.level, spec.mood)} deps={[frame, spec.level, spec.mood]} />
        </AbsoluteFill>
      );
    case "px-scene":
      return (
        <AbsoluteFill>
          <Px draw={(c) => drawObject(c, frame, spec.object)} deps={[frame, spec.object]} />
        </AbsoluteFill>
      );
    case "px-product": {
      const s = spring({ frame, fps: 30, config: { damping: 12 } });
      return (
        <AbsoluteFill>
          <Px draw={(c) => drawObject(c, frame, "glass")} deps={[frame]} />
          <div style={{ position: "absolute", left: 120, top: 640 + (1 - s) * 400, imageRendering: "pixelated" }}>
            {/* product drawn at low res then upscaled so it matches the pixel look */}
            <Img src={asset(spec.productImage)} style={{ height: 600, filter: "drop-shadow(8px 8px 0 rgba(0,0,0,0.35))" }} />
          </div>
        </AbsoluteFill>
      );
    }
    case "px-cta":
      return (
        <AbsoluteFill>
          <Px draw={(c) => drawObject(c, frame, "glass")} deps={[frame]} />
        </AbsoluteFill>
      );
  }
};

/** Pixel caption: '▶▶ stamp' top-left plus small pixel label bottom. */
export const PixelCaption: React.FC<{ stamp?: string; top: string; punch?: string }> = ({ stamp, top, punch }) => {
  const f = useCurrentFrame();
  return (
    <>
      {stamp && (
        <div style={{ position: "absolute", top: 120, left: 60, fontFamily: "PressStart2P", fontSize: 38, color: "#fff", textShadow: "4px 4px 0 #000" }}>
          <span style={{ color: "#ffe36b" }}>{f % 16 < 10 ? "▶▶" : "▶ "}</span> {stamp}
        </div>
      )}
      <div style={{ position: "absolute", top: 200, left: 48, right: 48, padding: "22px 26px", background: "rgba(8,6,14,0.85)", border: "4px solid #fff", fontFamily: "PressStart2P", fontSize: 30, lineHeight: 1.6, color: "#fff", textShadow: "4px 4px 0 #000" }}>
        {top}
        {punch && <div style={{ color: "#ffe36b", fontSize: 44, marginTop: 12 }}>{punch}</div>}
      </div>
    </>
  );
};
