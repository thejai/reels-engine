import { continueRender, delayRender, staticFile } from "remotion";

const WEIGHTS: ReadonlyArray<readonly [string, number]> = [
  ["Regular", 400],
  ["SemiBold", 600],
  ["Bold", 700],
  ["ExtraBold", 800],
  ["Black", 900],
];

let loaded = false;

/** Loads the bundled Inter font files so renders look the same on every machine. */
export function loadFonts(): void {
  if (loaded || typeof document === "undefined") return;
  loaded = true;
  const handle = delayRender("Loading Inter");
  const anton = new FontFace("Anton", `url(${staticFile("fonts/Anton-Regular.woff2")})`)
    .load()
    .then((face) => document.fonts.add(face));
  const pixel = new FontFace("PressStart2P", `url(${staticFile("fonts/PressStart2P.woff2")})`)
    .load()
    .then((face) => document.fonts.add(face));
  Promise.all([
    anton,
    pixel,
    ...WEIGHTS.map(([name, weight]) =>
      new FontFace("Inter", `url(${staticFile(`fonts/Inter-${name}.otf`)})`, {
        weight: String(weight),
      })
        .load()
        .then((face) => document.fonts.add(face)),
    ),
  ])
    .then(() => continueRender(handle))
    .catch((err: unknown) => {
      console.error("Font load failed", err);
      continueRender(handle);
    });
}
