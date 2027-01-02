import type { Scene3D } from "../engine/types";

/** Every 3D shot the engine can use, pre-rendered once as a 3 s clip (see scripts/render-clips.mjs). */
export const CLIP_FRAMES = 90;

export function clipKey(s: Scene3D): string | null {
  switch (s.kind) {
    case "papa-table":
      return `papa-${s.action}-${s.camera ?? "push"}`;
    case "anatomy":
      return `anatomy-${s.mode}`;
    case "brain":
      return `brain-${s.mode}`;
    case "daughter-phone":
      return "daughter-phone";
    case "product-fizz":
      return "product-fizz";
    case "walk":
      return "walk";
    case "plate":
      return "plate";
    case "cta":
      return "papa-awake-push";
  }
}

export const ALL_CLIPS: Scene3D[] = [
  ...(["doze", "jolt", "awake", "sweat", "chai"] as const).flatMap((action) =>
    (["wide", "push", "face"] as const).map((camera) => ({ kind: "papa-table" as const, action, camera })),
  ),
  ...(["spike", "crash", "steady"] as const).map((mode) => ({ kind: "anatomy" as const, mode })),
  { kind: "brain", mode: "low" },
  { kind: "brain", mode: "ok" },
  { kind: "daughter-phone" },
  { kind: "product-fizz", productImage: "" },
  { kind: "walk" },
  { kind: "plate", order: ["sabzi", "dal", "roti"] },
];
