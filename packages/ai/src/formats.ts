/** Video formats the dashboard can pick per account or per day. */
export type FormatId = "3d-cartoon-story" | "flat-vector-science" | "infographic-explainer" | "pixel-cutaway-timelapse";
export type FormatInfo = {
  id: FormatId;
  name: string;
  status: "ready" | "planned";
  look: string;
  bestFor: string;
  /** preview image served by the dashboard */
  preview: string;
  language: "hinglish" | "english";
  defaultVoice: string;
  /** scene kinds this format may use */
  scenes: string;
  /** writing rules handed to the script model */
  writingGuide: string;
};

/** Hook + pacing rules shared by every format (the reference reels never waste a second). */
export const HOOK_RULES = `HOOK AND PACING (most important):
- Shot 1 IS the hook: a pattern interrupt in the first second. 3-6 spoken words max. A shocking claim, a direct question to the viewer, or a "galti" in the middle of happening. Never a slow setup like "Let me tell you" or "Aaj hum baat karenge".
- Shot 2 answers or twists shot 1 immediately (open a loop the viewer must stay for).
- Every shot: 3-9 spoken words, about 1-2.5 seconds. Cut constantly; no shot over 3 seconds.
- 8-13 shots total, 18-35 seconds.
- Captions: "top" 1-4 words, "punch" 1-4 words that land on a key spoken word (set punchWord to its index).
- sfx: "boom" or "tick" on shot 1, "whoosh" on normal cuts, "ding" on the payoff, "fizz" on product shots.
- The product appears ONCE, as one step of a routine, never as the hero of the reel.`;

export const FORMATS: FormatInfo[] = [
  {
    id: "3d-cartoon-story",
    name: "3D cartoon family story",
    status: "ready",
    look: "Rounded 3D characters (papa, beti) at home, anatomy x-ray with glowing sugar, glowing two-line Hinglish captions, numbered badges.",
    bestFor: "Relatable family problem → what happens inside the body → simple routine.",
    preview: "/formats/3d-cartoon-story.jpg",
    language: "hinglish",
    defaultVoice: "FZkK3TvQ0pjyDmT8fzIW",
    scenes: "papa-table (action doze|jolt|awake|sweat|chai, camera wide|push|face), anatomy (mode spike|crash|steady, meter), brain (low|ok), daughter-phone, product-fizz, walk, plate (order), cta (last shot)",
    writingGuide: "Family story. Shot 1 shows papa mid-galti. Then 2-3 inside-the-body shots, symptom badges (3 items), the turn (beti ne routine badla), 3-step routine badges where the product is step 1, payoff, cta.",
  },
  {
    id: "flat-vector-science",
    name: "Flat vector science",
    status: "ready",
    look: "2D flat character in a dark teal room, x-ray reveals (brain, legs, gut), a clock, small word-by-word captions, calm narration.",
    bestFor: "'Why does your body do X?' curiosity questions.",
    preview: "/formats/flat-vector-science.jpg",
    language: "english",
    defaultVoice: "VynqN8qbEfEZNZlVOik7",
    scenes: "fv-person (pose sit|jiggle|drink|slump, xray none|brain|legs|gut), fv-object (glass|clock|brain|plate|phone, label), fv-stat (value, label), fv-product, fv-cta (last shot)",
    writingGuide: "Open with a 'Why do you…?' question to the viewer. Explain the mechanism with 2-3 x-ray shots, give 2-3 fixes (product is one), end with 'Send this to someone who…'. Captions: put the whole sentence across top+punch.",
  },
  {
    id: "infographic-explainer",
    name: "Infographic explainer",
    status: "ready",
    look: "Cream and navy boards, crowds of small figures for statistics, red title bars, label boxes, particles flowing through a cutaway.",
    bestFor: "Stat-led health awareness: deficiencies, absorption, food habits.",
    preview: "/formats/infographic-explainer.jpg",
    language: "hinglish",
    defaultVoice: "FZkK3TvQ0pjyDmT8fzIW",
    scenes: "ig-crowd (percent, label), ig-title (text, sub), ig-flow (stages, absorbed), ig-plate (items), ig-compare (left, right, winner), ig-product, ig-cta (last shot)",
    writingGuide: "Open with a red title slam or a crowd stat (only use a percentage you are sure of, otherwise use ig-title). Name the hidden cause, show it with flow/compare/plate, give the fix (product is one step), cta.",
  },
  {
    id: "pixel-cutaway-timelapse",
    name: "Pixel-art time-lapse",
    status: "ready",
    look: "Pixel-art blood-vessel cross-section with fast-forward stamps (▶▶ 30 MIN, 3 HR) showing a process over time.",
    bestFor: "'What happens when…' processes over time (after a meal, after a sweet, overnight).",
    preview: "/formats/pixel-cutaway-timelapse.jpg",
    language: "english",
    defaultVoice: "VynqN8qbEfEZNZlVOik7",
    scenes: "px-cutaway (stamp like '30 MIN', level 0..1 = how much sugar, mood calm|rush|crash), px-scene (plate|clock|person|glass), px-product, px-cta (last shot)",
    writingGuide: "One continuous process in time order. Every px-cutaway gets a later stamp. Short punchy narration. Fix with product as one step, cta.",
  },
];

export const formatById = (id: string) => FORMATS.find((f) => f.id === id);
