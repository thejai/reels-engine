/**
 * Copy for the "Neend nahi, sugar crash tha" reel (Four Atoms Sugar Support Fizz).
 * `*text*` = highlighted, `\n` = line break. Scene lengths are in frames at 30 fps.
 * Later phases will generate this object from Claude-written script JSON.
 */
export const sugarCrashScript = {
  hook: {
    frames: 90,
    line1: "Papa roz *4 baje*\nso jaate the...",
    line2: "humne socha\n*budhapa* hai",
  },
  chai: {
    frames: 150,
    line: "Chai + 2 biscuit\n= *energy*, right?",
    verdict: "*Galat.*",
  },
  graph: {
    frames: 210,
    title: "*Galti* wahi thi.",
    labels: { lunch: "Heavy lunch", spike: "Sugar spike", crash: "Crash", after: "Neend + craving" },
    baseline: "normal",
  },
  cycle: {
    frames: 210,
    line: "Crash ke baad?\n*Aur meetha* khaane ka mann",
    nodes: ["Heavy lunch", "Sugar spike", "Crash", "Craving"],
    center: "roz ka\ncycle",
    footer: "Cycle *repeat.*",
  },
  product: {
    frames: 140,
    header: "Ab papa ka *naya routine:*",
    step: "1. Lunch se pehle\n*1 glass fizz*",
  },
  routine: {
    frames: 160,
    header: "Papa ka *naya routine:*",
    steps: ["Lunch se pehle *1 glass fizz*", "Khaane ke baad *10 min walk*", "Roti se pehle *sabzi-dal*"],
  },
  result: {
    frames: 120,
    line1: "*3 hafte* baad:",
    line2: "4 baje wali neend\n*gayab*",
  },
  cta: {
    frames: 120,
    keyword: "FIZZ",
    line1: "Comment *FIZZ*",
    line2: "routine bhej denge",
    line3: "Save karo *papa ke liye*",
    disclaimer: "Supplement hai, medicine nahi. Diabetes ya sugar ki dawa lete hain? Pehle doctor se poochein.",
  },
} as const;

export type SugarCrashScript = typeof sugarCrashScript;

export const sugarCrashDuration = Object.values(sugarCrashScript).reduce(
  (sum, scene) => sum + scene.frames,
  0,
);
