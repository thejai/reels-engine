import type { Organ, OrganState } from "./body";
import type { PropKind } from "./props";
import type { DevotionalScene } from "./devotional";
import type { CollageScene, DiagramScene, KineticScene, MapScene, PlaceScene } from "./scenes";
import type { Expression, Look, PoseName } from "./rig";
import type { SetId, TimeOfDay } from "./sets";
import type { ToonStyleId } from "./styles";

export type Aspect = "9:16" | "16:9" | "1:1";
export const ASPECT_SIZE: Record<Aspect, { width: number; height: number }> = {
  "9:16": { width: 1080, height: 1920 },
  "16:9": { width: 1920, height: 1080 },
  "1:1": { width: 1080, height: 1080 },
};

export type CastMember = { id: string; name: string; look: Look };

export type ToonActor = {
  id: string;
  /** 0..1 across the stage */
  x: number;
  pose: PoseName;
  /** pose it moves into at mid-shot (the "action") */
  toPose?: PoseName;
  expression: Expression;
  toExpression?: Expression;
  facing?: 1 | -1;
  walk?: "none" | "in-left" | "in-right" | "out-left" | "out-right";
  behind?: boolean;
};

export type ToonPropPlacement = { kind: PropKind; x: number; y: number; size: number; inHand?: string; appearAt?: number };

export type ToonScene =
  | {
      kind: "toon";
      set: SetId;
      time: TimeOfDay;
      cast: ToonActor[];
      props: ToonPropPlacement[];
      thought?: { of: string; prop: PropKind } | null;
      camera: "wide" | "medium" | "close" | "push" | "pan" | "shake";
      focus?: string | null;
    }
  | { kind: "body"; organ: Organ; state: OrganState; label?: string }
  | { kind: "product-hero"; set: SetId; presenter?: string | null; label?: string }
  | PlaceScene
  | MapScene
  | DiagramScene
  | KineticScene
  | CollageScene
  | DevotionalScene;

export type ToonShot = {
  vo: string;
  /** what the viewer sees (storyboard text) */
  visual?: string;
  /** what the narrator SAYS, when it must differ from the caption (pronunciation fixes) */
  say?: string;
  caption: { top: string; punch: string; punchWord?: number };
  scene: ToonScene;
  sfx?: "whoosh" | "pop" | "ding" | "boom" | "tick" | "fizz" | "none";
};

export type ToonScript = {
  id: string;
  format: "toon";
  style: ToonStyleId;
  aspect: Aspect;
  title: string;
  voiceId: string;
  language?: "hinglish" | "english" | "hindi";
  cast: CastMember[];
  productImage?: string;
  keyword?: string;
  disclaimer?: string;
  /** optional soft music bed under the voice, e.g. music/devotional.mp3 */
  music?: string;
  /** ElevenLabs voice_settings overrides (devotional: slower, steadier) */
  voiceSettings?: { stability?: number; style?: number; speed?: number };
  shots: ToonShot[];
};
