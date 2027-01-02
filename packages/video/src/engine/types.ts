/** A reel script: what an LLM (or a person) writes; the engine turns it into video. */
export type FormatId = "3d-cartoon-story" | "flat-vector-science" | "infographic-explainer" | "pixel-cutaway-timelapse";
export type CaptionColor = "orange" | "yellow" | "green";
export type Sfx = "whoosh" | "pop" | "ding" | "boom" | "tick" | "fizz";

export type ReelScript = {
  id: string;
  format: FormatId;
  title: string;
  voiceId: string;
  language?: "hinglish" | "english";
  shots: Shot[];
  disclaimer?: string;
  /** comment keyword shown on the last shot of generated-image reels */
  keyword?: string;
};

export type Shot = {
  /** voiceover line; Hindi is best written in Devanagari for pronunciation */
  vo: string;
  caption: { top: string; punch?: string; color?: CaptionColor; /** index of the VO word where the punch lands */ punchWord?: number };
  scene: SceneSpec;
  /** numbered step / symptom badges shown at the bottom */
  badges?: { items: string[]; active: number; color?: CaptionColor };
  /** sound effect on the cut (default whoosh) */
  sfx?: Sfx | "none";
};

/** 3D cartoon story scenes */
export type Scene3D =
  | { kind: "papa-table"; action: "doze" | "jolt" | "awake" | "sweat" | "chai"; camera?: "wide" | "push" | "face" }
  | { kind: "anatomy"; mode: "spike" | "crash" | "steady"; meter?: boolean }
  | { kind: "brain"; mode: "low" | "ok" }
  | { kind: "daughter-phone" }
  | { kind: "product-fizz"; productImage: string }
  | { kind: "walk" }
  | { kind: "plate"; order: string[] }
  | { kind: "cta"; keyword: string };

/** flat vector science scenes */
export type SceneFlat =
  | { kind: "fv-person"; pose: "sit" | "jiggle" | "drink" | "slump"; xray?: "none" | "brain" | "legs" | "gut" }
  | { kind: "fv-object"; object: "glass" | "clock" | "brain" | "plate" | "phone"; label?: string }
  | { kind: "fv-stat"; value: string; label: string }
  | { kind: "fv-product"; productImage: string }
  | { kind: "fv-cta"; keyword: string };

/** infographic explainer scenes */
export type SceneInfo =
  | { kind: "ig-crowd"; percent: number; label: string }
  | { kind: "ig-title"; text: string; sub?: string }
  | { kind: "ig-flow"; stages: string[]; absorbed?: string }
  | { kind: "ig-plate"; items: string[] }
  | { kind: "ig-compare"; left: string; right: string; winner: "left" | "right" }
  | { kind: "ig-product"; productImage: string }
  | { kind: "ig-cta"; keyword: string };

/** pixel-art time-lapse scenes */
export type ScenePixel =
  | { kind: "px-cutaway"; stamp: string; level: number; mood: "calm" | "rush" | "crash" }
  | { kind: "px-scene"; object: "plate" | "clock" | "person" | "glass" }
  | { kind: "px-product"; productImage: string }
  | { kind: "px-cta"; keyword: string };

/** AI-generated still for this shot, animated with a camera move */
export type SceneImage = { kind: "image"; src: string; camera: "zoom-in" | "zoom-out" | "pan-left" | "pan-right" | "pan-up" | "shake" };

export type SceneSpec = Scene3D | SceneFlat | SceneInfo | ScenePixel | SceneImage;

/** Produced by scripts/voice.mjs after TTS; consumed by the renderer. */
export type Timeline = {
  script: ReelScript;
  fps: number;
  shots: { from: number; frames: number; audio: string | null; words: { text: string; start: number; end: number }[] }[];
  totalFrames: number;
};
