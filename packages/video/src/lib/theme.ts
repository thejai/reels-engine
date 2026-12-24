export const REEL = { width: 1080, height: 1920, fps: 30 } as const;

/** Instagram overlays the bottom ~350px and the right ~140px with UI; keep key content inside. */
export const SAFE = { top: 200, bottom: 1500, side: 80 } as const;

export const theme = {
  bgTop: "#1d1030",
  bgBottom: "#08060d",
  purple: "#a874ff",
  purpleDeep: "#6a3fc2",
  lilac: "#d9c2ff",
  yellow: "#ffd84d",
  red: "#ff4d5e",
  green: "#3ddc84",
  white: "#ffffff",
  muted: "rgba(255,255,255,0.62)",
  card: "rgba(255,255,255,0.07)",
  cardBorder: "rgba(255,255,255,0.14)",
  font: "Inter, 'Inter Display', system-ui, sans-serif",
} as const;
