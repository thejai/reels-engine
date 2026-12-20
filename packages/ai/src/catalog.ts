/** What the Create screen offers. Kept here so web + worker agree. */
export const STYLE_CATALOG = [
  { id: "chibi", name: "Chibi Cartoon", tagline: "Big-head characters, flat warm colours, playful", preview: "/styles/chibi.jpg" },
  { id: "folk", name: "Folk Scroll", tagline: "Indian story-scroll, patterned figures, night sky", preview: "/styles/folk.jpg" },
  { id: "puppet", name: "Cutout Puppet", tagline: "Paper puppets with jointed limbs, warm rooms", preview: "/styles/puppet.jpg" },
  { id: "diorama", name: "Temple Diorama", tagline: "Glowing arches, brass lamps, indigo night", preview: "/styles/diorama.jpg" },
  { id: "storybook", name: "Painterly Storybook", tagline: "Soft painted light, warm illustrated scenes", preview: "/styles/storybook.jpg" },
  { id: "cel", name: "Cinematic Cel", tagline: "Bold silhouettes, two-tone shading, sunsets", preview: "/styles/cel.jpg" },
  { id: "pixel", name: "Pixel Art", tagline: "16-bit sprites on a crisp pixel grid", preview: "/styles/pixel.jpg" },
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
