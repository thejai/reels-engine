import * as THREE from "three";

const cache = new Map<string, THREE.Texture>();

function canvasTexture(key: string, size: number, draw: (ctx: CanvasRenderingContext2D, s: number) => void, repeat = 1) {
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("2d context unavailable");
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = 8;
  cache.set(key, tex);
  return tex;
}

/** Cream block-print tablecloth: red rings and green diamonds. */
export const tableclothTexture = () =>
  canvasTexture(
    "tablecloth",
    512,
    (ctx, s) => {
      ctx.fillStyle = "#f3ead9";
      ctx.fillRect(0, 0, s, s);
      const cell = s / 4;
      for (let y = 0; y < 4; y++) {
        for (let x = 0; x < 4; x++) {
          const cx = x * cell + cell / 2;
          const cy = y * cell + cell / 2;
          ctx.strokeStyle = "#d8564a";
          ctx.lineWidth = 7;
          ctx.beginPath();
          ctx.arc(cx, cy, cell * 0.38, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = "#5c9a62";
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(cx, cy, cell * 0.3, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = "#e9a03b";
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(Math.PI / 4);
          ctx.fillRect(-cell * 0.09, -cell * 0.09, cell * 0.18, cell * 0.18);
          ctx.restore();
        }
      }
    },
    3,
  );

/** Knitted-vest dots. */
export const vestTexture = () =>
  canvasTexture(
    "vest",
    256,
    (ctx, s) => {
      ctx.fillStyle = "#8b3a22";
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = "#d9a07a";
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          ctx.beginPath();
          ctx.arc(x * 16 + (y % 2) * 8 + 4, y * 16 + 4, 1.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    },
    4,
  );

/** Warm wallpaper with a subtle damask grid. */
export const wallTexture = () =>
  canvasTexture(
    "wall",
    512,
    (ctx, s) => {
      const g = ctx.createLinearGradient(0, 0, 0, s);
      g.addColorStop(0, "#5a2a1e");
      g.addColorStop(1, "#3a1a12");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = "rgba(255,190,120,0.10)";
      for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
          ctx.save();
          ctx.translate(x * 64 + 32 + (y % 2) * 32, y * 64 + 32);
          ctx.rotate(Math.PI / 4);
          ctx.fillRect(-9, -9, 18, 18);
          ctx.restore();
        }
      }
    },
    3,
  );

/** Roti with brown spots. */
export const rotiTexture = () =>
  canvasTexture("roti", 256, (ctx, s) => {
    ctx.fillStyle = "#e2b97a";
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 40; i++) {
      const x = (Math.sin(i * 91.7) * 0.5 + 0.5) * s;
      const y = (Math.sin(i * 47.3 + 1) * 0.5 + 0.5) * s;
      ctx.fillStyle = `rgba(120,60,20,${0.25 + (i % 5) * 0.08})`;
      ctx.beginPath();
      ctx.ellipse(x, y, 6 + (i % 4) * 3, 4 + (i % 3) * 2, i, 0, Math.PI * 2);
      ctx.fill();
    }
  });

/** Clock face showing numerals as ticks. */
export const clockFaceTexture = () =>
  canvasTexture("clock", 256, (ctx, s) => {
    ctx.fillStyle = "#f6efe2";
    ctx.beginPath();
    ctx.arc(s / 2, s / 2, s / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#2a1a10";
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.lineWidth = i % 3 === 0 ? 10 : 5;
      ctx.beginPath();
      ctx.moveTo(s / 2 + Math.sin(a) * s * 0.36, s / 2 - Math.cos(a) * s * 0.36);
      ctx.lineTo(s / 2 + Math.sin(a) * s * 0.45, s / 2 - Math.cos(a) * s * 0.45);
      ctx.stroke();
    }
  });
