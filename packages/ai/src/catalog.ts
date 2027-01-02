/** What the Create screen offers. Kept here so web + worker agree. */
export const STYLE_CATALOG = [
  { id: "chibi", name: "Chibi Cartoon", tagline: "Big-head characters, flat warm colours, playful", preview: "/styles/chibi.jpg" },
  { id: "folk", name: "Folk Scroll", tagline: "Indian story-scroll, patterned figures, night sky", preview: "/styles/folk.jpg" },
  { id: "puppet", name: "Cutout Puppet", tagline: "Paper puppets with jointed limbs, warm rooms", preview: "/styles/puppet.jpg" },
  { id: "diorama", name: "Temple Diorama", tagline: "Glowing arches, brass lamps, indigo night", preview: "/styles/diorama.jpg" },
  { id: "storybook", name: "Painterly Storybook", tagline: "Soft painted light, warm illustrated scenes", preview: "/styles/storybook.jpg" },
  { id: "cel", name: "Cinematic Cel", tagline: "Bold silhouettes, two-tone shading, sunsets", preview: "/styles/cel.jpg" },
  { id: "pixel", name: "Pixel Art", tagline: "16-bit sprites on a crisp pixel grid", preview: "/styles/pixel.jpg" },
  { id: "collage", name: "Paper Collage", tagline: "Documentary cut-paper: torn photos, red marker", preview: "/styles/collage.jpg" },
  { id: "chalk", name: "Math Board", tagline: "Dark board, glowing strokes that draw on", preview: "/styles/chalk.jpg" },
  { id: "kinetic", name: "Kinetic Type", tagline: "Word slams, big numbers, hard cuts", preview: "/styles/kinetic.jpg" },
  { id: "bhakti", name: "Bhakti Night", tagline: "Indigo night, golden arches, deities on clouds", preview: "/styles/bhakti.jpg" },
] as const;

/** Video formats: each is a different visual grammar (mix of scene kinds), not just a colour scheme. */
export const FORMAT_CATALOG = [
  { id: "auto", name: "Auto", tagline: "Picks the format from your topic", preview: "/formats/auto.jpg", ref: "" },
  { id: "story", name: "Cartoon Story", tagline: "Characters act it out, in the real place", preview: "/formats/story.jpg", ref: "3D-cartoon reels" },
  { id: "documentary", name: "Documentary", tagline: "Places, maps, clippings, timelines", preview: "/formats/documentary.jpg", ref: "Vox director · Opuscar" },
  { id: "explainer", name: "Science Explainer", tagline: "Diagrams that build with the voice", preview: "/formats/explainer.jpg", ref: "Manim · Art-motion" },
  { id: "devotional", name: "Spiritual / Bhakti", tagline: "Vidhi, mantra, katha: calm devotional reels", preview: "/formats/devotional.jpg", ref: "Hanuman-ji vidhi reel" },
  { id: "kinetic", name: "Kinetic Launch", tagline: "Word slams and big numbers", preview: "/formats/kinetic.jpg", ref: "Brag" },
] as const;

export const PLATFORM_CATALOG = [
  { id: "instagram-reel", name: "Instagram Reel", aspect: "9:16", form: "short", icon: "◧" },
  { id: "youtube-shorts", name: "YouTube Shorts", aspect: "9:16", form: "short", icon: "▶" },
  { id: "youtube", name: "YouTube Video", aspect: "16:9", form: "long", icon: "▭" },
  { id: "square-feed", name: "Square Post", aspect: "1:1", form: "short", icon: "◻" },
] as const;

export const LENGTHS = {
  short: [15, 30, 45, 60],
  long: [90, 120, 180, 300],
} as const;
