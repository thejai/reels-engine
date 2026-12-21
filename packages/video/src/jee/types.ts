/**
 * JEE reel script: ONE persistent 3D world (real units: metres, y up, floor at y = 0) plus shots.
 * Each shot animates objects with keyframes or physics presets, moves the camera, and shows overlays
 * (question card, timer, formulas, answer, CTA). Written by the JEE director, rendered by JeeReel.
 */
export type Vec3 = [number, number, number];
/** a point: absolute [x,y,z], or "obj:<id>" / "obj:<id>+[dx,dy,dz]" (follows the object) */
export type PointRef = Vec3 | string;

export type MaterialPreset = "ceramic" | "plastic" | "metal" | "gold" | "copper" | "glass" | "wood" | "rubber" | "glow" | "liquid" | "chalk";

export type JeeObject = {
  id: string;
  kind:
    | "block" | "ball" | "cylinder" | "cone" | "rod" | "plank" | "disc" | "ring" | "hemisphere" | "incline" | "table" | "wall" | "ceiling"
    | "pulley" | "rope" | "spring" | "arrow" | "path" | "label"
    | "charge" | "plate" | "wire" | "battery" | "resistor" | "bulb" | "magnet" | "coil" | "field"
    | "lens" | "mirror" | "ray" | "tank"
    | "monkey" | "person" | "car" | "planet" | "tree"
    | "atom" | "molecule" | "lattice" | "orbital"
    | "axes" | "curve" | "surface" | "polyhedron" | "grid3d";
  position?: Vec3;
  /** degrees */
  rotation?: Vec3;
  /** generic size: [w,h,d] for blocks, [r] for balls, [r,h] for cylinders, length for rods... */
  size?: number[];
  color?: string;
  material?: MaterialPreset;
  opacity?: number;
  /** short label floating next to the object ("m = 2 kg", "T", "30°") */
  label?: string;
  // kind-specific
  points?: PointRef[]; // rope / wire / ray / path / curve control points
  from?: PointRef; // arrow / spring
  to?: PointRef;
  angle?: number; // incline angle (deg), lens focal sign etc.
  sign?: 1 | -1; // charge sign, lens convex(1)/concave(-1)
  formula?: string; // curve: y = f(x) in JS syntax using x, e.g. "Math.sin(x)"; surface: z = f(x,y)
  range?: [number, number];
  atoms?: { el: string; at: Vec3 }[]; // molecule
  bonds?: [number, number, number?][]; // atom index pairs (+ order)
  lattice?: "sc" | "bcc" | "fcc" | "hcp" | "nacl";
  orbital?: "s" | "px" | "py" | "pz" | "dxy" | "dz2";
  shape?: "cube" | "tetrahedron" | "pyramid" | "octahedron" | "prism" | "cuboid" | "sphere-in-cube" | "cone-in-cylinder";
  dims?: number[]; // grid3d [nx, ny, nz]
  visible?: boolean;
};

export type Track = {
  target: string; // object id, or "camera"
  prop: "position" | "rotation" | "scale" | "opacity" | "visible" | "progress" | "color" | "label" | "lookAt" | "fov";
  /** [t, value] with t in 0..1 of the shot */
  keys: [number, unknown][];
  ease?: "linear" | "inOut" | "out" | "in" | "bounce";
};

/** Physics presets, turned into dense keyframes at build time. */
export type Motion =
  | { target: string; type: "projectile"; v0: number; angleDeg: number; g?: number; from?: Vec3; duration?: number; timeScale?: number }
  | { target: string; type: "fall"; height: number; g?: number; timeScale?: number }
  | { target: string; type: "rotate"; axis: "x" | "y" | "z"; turns: number }
  | { target: string; type: "shm"; axis: "x" | "y" | "z"; amplitude: number; cycles: number }
  | { target: string; type: "orbit"; center: Vec3; radius: number; turns: number; plane?: "xz" | "xy" }
  | { target: string; type: "slide"; to: Vec3 }
  | { target: string; type: "climb"; to: Vec3 };

export type Overlay =
  | { kind: "title"; small?: string; main: string } // main may contain $LaTeX$
  | { kind: "question"; compact?: boolean }
  | { kind: "timer"; seconds: number }
  | { kind: "formula"; lines: string[]; at?: "top" | "middle" | "bottom" } // LaTeX lines, revealed one by one
  | { kind: "answer" }
  | { kind: "trap"; text: string } // "99% students yahan galti karte hain"
  | { kind: "stat"; text: string } // "Toppers: 8 sec"
  | { kind: "cta" };

export type JeeShot = {
  vo: string;
  say?: string;
  /** Hinglish subtitle; the punch word is highlighted */
  caption: { top: string; punch: string };
  /** extra silent seconds held after the line (the timer) */
  hold?: number;
  camera?: { from?: Vec3; to?: Vec3; lookAt?: Vec3; fov?: number };
  tracks?: Track[];
  motions?: Motion[];
  overlays?: Overlay[];
  sfx?: "tick" | "whoosh" | "pop" | "ding" | "boom" | "none";
};

export type JeeQuestion = {
  source: string; // "JEE Main 2025 · 2 April · Shift 1"
  subject: "physics" | "chemistry" | "maths";
  text: string;
  options: string[];
  answer: string; // "a".."d" or number
  kind: "mcq" | "numerical";
};

export type JeeScript = {
  id: string;
  format: "jee";
  aspect: "9:16" | "16:9" | "1:1";
  title: string;
  voiceId: string;
  language?: string;
  voiceSettings?: { stability?: number; style?: number; speed?: number };
  music?: string;
  theme?: "studio-dark" | "studio-light" | "sand";
  question: JeeQuestion;
  cta: { text: string; keyword: string; handle: string };
  world: JeeObject[];
  shots: JeeShot[];
};
