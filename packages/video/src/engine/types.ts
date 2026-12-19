/** A reel script: what an LLM (or a person) writes; the engine turns it into video. */
export type ReelScript = {
  id: string;
  format: FormatId;
  title: string;
  voiceId: string;
  shots: Shot[];
  disclaimer?: string;
};

export type FormatId = "3d-cartoon-story" | "flat-vector-science" | "infographic-explainer" | "pixel-cutaway-timelapse";

export type CaptionColor = "orange" | "yellow" | "green";

export type Shot = {
  /** voiceover line; Hindi is best written in Devanagari for pronunciation */
  vo: string;
  caption: { top: string; punch?: string; color?: CaptionColor; /** index of the VO word where the punch lands */ punchWord?: number };
  scene: SceneSpec;
  /** numbered step / symptom badges shown at the bottom */
  badges?: { items: string[]; active: number; color?: CaptionColor };
};

export type SceneSpec =
  | { kind: "papa-table"; action: "doze" | "jolt" | "awake" | "sweat" | "chai"; camera?: "wide" | "push" | "face" }
  | { kind: "anatomy"; mode: "spike" | "crash" | "steady"; meter?: boolean }
  | { kind: "brain"; mode: "low" | "ok" }
  | { kind: "daughter-phone" }
  | { kind: "product-fizz"; productImage: string }
  | { kind: "walk" }
  | { kind: "plate"; order: string[] }
  | { kind: "cta"; keyword: string };

/** Produced by scripts/voice.mjs after TTS; consumed by the renderer. */
export type Timeline = {
  script: ReelScript;
  fps: number;
  shots: { from: number; frames: number; audio: string; words: { text: string; start: number; end: number }[] }[];
  totalFrames: number;
};
