/** Video formats the dashboard can pick per account or per day. `ready` = the renderer exists. */
export type FormatInfo = {
  id: "3d-cartoon-story" | "flat-vector-science" | "infographic-explainer" | "pixel-cutaway-timelapse";
  name: string;
  status: "ready" | "planned";
  look: string;
  bestFor: string;
  /** writing rules handed to the script model */
  writingGuide: string;
};

export const FORMATS: FormatInfo[] = [
  {
    id: "3d-cartoon-story",
    name: "3D cartoon family story",
    status: "ready",
    look: "Rounded 3D characters (papa, daughter) at home, anatomy x-ray cutaways with glowing particles, glowing two-line Hinglish captions, numbered badges.",
    bestFor: "Relatable family problem -> body explanation -> simple routine (product is one step).",
    writingGuide:
      "Hook in shot 1 with a relatable family 'galti'. Then 'par andar kya ho raha tha?' and 2-3 anatomy shots. Then a turn (beti ne reel dekhi), a 3-step routine where the product is ONE step, a payoff, and a comment-keyword CTA. 12-16 shots, each VO line 4-9 words, Hindi VO in Devanagari, captions in Latin-script Hinglish: 'top' 2-4 words, 'punch' 1-3 words.",
  },
  {
    id: "flat-vector-science",
    name: "Flat vector science (zhscience style)",
    status: "planned",
    look: "2D flat character in a dark teal room, x-ray reveals (brain, blood in legs), a clock, small word-by-word captions, calm English narration.",
    bestFor: "'Why does your body do X?' curiosity questions.",
    writingGuide: "Open with a 'Why…' question, cite one study, explain the mechanism, end with a 'send this to someone who…' line.",
  },
  {
    id: "infographic-explainer",
    name: "Infographic explainer (anaemia style)",
    status: "planned",
    look: "Cream backgrounds, crowds of small Indian women for statistics, label boxes, particles flowing through a cutaway gut, bold red title bars.",
    bestFor: "Stat-led health awareness (deficiencies, absorption, food habits).",
    writingGuide: "Lead with a shocking stat, name the hidden cause, show 2-3 mechanisms with labels, end with a fix.",
  },
  {
    id: "pixel-cutaway-timelapse",
    name: "Pixel-art medical time-lapse",
    status: "planned",
    look: "Pixel-art body cross-section with fast-forward stamps ('▶▶ 10 MIN', 'DAY 3') showing a process over time.",
    bestFor: "'What happens when…' processes (bruise healing, digestion, sugar after a meal).",
    writingGuide: "One continuous process, 6-10 timestamped stages, minimal narration.",
  },
];
