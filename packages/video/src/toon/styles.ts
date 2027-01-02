/**
 * Seven code-drawn visual styles. One shared scene/character engine; each style changes
 * proportions, line, shading, palette, texture and caption treatment.
 * Visual direction adapted from the user's style briefs (folk scroll, cutout puppet, temple diorama,
 * painterly storybook, cinematic cel, chibi, pixel art). Techniques informed by anidoodle (Apache-2.0).
 */
export type ToonStyleId = "chibi" | "pixel" | "folk" | "puppet" | "diorama" | "storybook" | "cel" | "collage" | "chalk" | "kinetic" | "bhakti";

export type ToonStyle = {
  id: ToonStyleId;
  name: string;
  tagline: string;
  /** body height in heads: chibi ~2.6, folk ~6 (elongated) */
  heads: number;
  outline: string;
  outlineWidth: number;
  /** flat | cel (2-tone) | soft (painted gradients) */
  shading: "flat" | "cel" | "soft";
  /** visible circular joints (paper puppet) */
  joints: boolean;
  /** draw at low res and snap to pixels */
  pixel: boolean;
  palette: {
    sky: [string, string];
    ground: string;
    wall: string;
    accent: string;
    accent2: string;
    gold: string;
    ink: string;
    paper: string;
  };
  texture: "none" | "paper" | "grain" | "dither" | "canvas";
  frame: "none" | "folk-border" | "arch";
  caption: { font: string; color: string; emphasis: string; stroke: string; band: "upper" | "lower"; backing: boolean; size: number };
  /** ambient light glow intensity (diorama lamps, cel sunsets) */
  glow: number;
};

export const TOON_STYLES: Record<ToonStyleId, ToonStyle> = {
  chibi: {
    id: "chibi",
    name: "Chibi cartoon",
    tagline: "Big-head characters, flat warm colours, playful staging",
    heads: 2.6,
    outline: "#30221D",
    outlineWidth: 7,
    shading: "flat",
    joints: false,
    pixel: false,
    palette: { sky: ["#F3D9B1", "#D8B283"], ground: "#B98B5E", wall: "#E9C79A", accent: "#B9383C", accent2: "#4E8D60", gold: "#E2A33A", ink: "#30221D", paper: "#FBEBD3" },
    texture: "none",
    frame: "none",
    caption: { font: "Inter", color: "#FFFFFF", emphasis: "#FFD33D", stroke: "#1C120E", band: "lower", backing: false, size: 66 },
    glow: 0,
  },
  pixel: {
    id: "pixel",
    name: "Pixel art",
    tagline: "16-bit sprites on a crisp grid, chiptune energy",
    heads: 3,
    outline: "#182544",
    outlineWidth: 6,
    shading: "cel",
    joints: false,
    pixel: true,
    palette: { sky: ["#57416B", "#182544"], ground: "#527858", wall: "#AF593D", accent: "#E2A33A", accent2: "#527858", gold: "#F4D990", ink: "#182544", paper: "#F4D990" },
    texture: "dither",
    frame: "none",
    caption: { font: "Inter", color: "#FFFFFF", emphasis: "#F4D990", stroke: "#0B1020", band: "lower", backing: true, size: 58 },
    glow: 0,
  },
  folk: {
    id: "folk",
    name: "Folk scroll",
    tagline: "Indian story-scroll: patterned figures, borders, open night sky",
    heads: 4.4,
    outline: "#25112F",
    outlineWidth: 6,
    shading: "flat",
    joints: false,
    pixel: false,
    palette: { sky: ["#25112F", "#17304D"], ground: "#467249", wall: "#17304D", accent: "#B62D22", accent2: "#467249", gold: "#D8A52B", ink: "#25112F", paper: "#F3E3B9" },
    texture: "paper",
    frame: "folk-border",
    caption: { font: "Georgia", color: "#F3E3B9", emphasis: "#D8A52B", stroke: "#25112F", band: "upper", backing: false, size: 62 },
    glow: 0.15,
  },
  puppet: {
    id: "puppet",
    name: "Cutout puppet",
    tagline: "Paper puppets with jointed limbs in warm illustrated rooms",
    heads: 3.6,
    outline: "#29110B",
    outlineWidth: 9,
    shading: "flat",
    joints: true,
    pixel: false,
    palette: { sky: ["#D99B3D", "#B96924"], ground: "#6F201C", wall: "#D99B3D", accent: "#6F201C", accent2: "#247552", gold: "#D99B3D", ink: "#29110B", paper: "#F1D9AE" },
    texture: "paper",
    frame: "none",
    caption: { font: "Inter", color: "#FFFFFF", emphasis: "#FFD33D", stroke: "#1A0A05", band: "lower", backing: false, size: 64 },
    glow: 0.1,
  },
  diorama: {
    id: "diorama",
    name: "Temple diorama",
    tagline: "Layered luminous stage: arches, brass lamps, indigo night",
    heads: 5,
    outline: "#2A0F14",
    outlineWidth: 4,
    shading: "soft",
    joints: false,
    pixel: false,
    palette: { sky: ["#101B38", "#3C1019"], ground: "#3C1019", wall: "#3C1019", accent: "#F5A83B", accent2: "#D4A23B", gold: "#D4A23B", ink: "#101B38", paper: "#FFF0C7" },
    texture: "grain",
    frame: "arch",
    caption: { font: "Georgia", color: "#FFF0C7", emphasis: "#F5A83B", stroke: "#0A0F20", band: "upper", backing: true, size: 60 },
    glow: 0.9,
  },
  storybook: {
    id: "storybook",
    name: "Painterly storybook",
    tagline: "Soft painted light, fine lines, warm illustrated scenes",
    heads: 4.6,
    outline: "#67452D",
    outlineWidth: 3,
    shading: "soft",
    joints: false,
    pixel: false,
    palette: { sky: ["#EEE2C9", "#D79A37"], ground: "#887D70", wall: "#E8D8B8", accent: "#D79A37", accent2: "#67727C", gold: "#D79A37", ink: "#67452D", paper: "#EEE2C9" },
    texture: "canvas",
    frame: "none",
    caption: { font: "Georgia", color: "#FFF8EA", emphasis: "#F2C46A", stroke: "#3A2717", band: "lower", backing: true, size: 58 },
    glow: 0.35,
  },
  cel: {
    id: "cel",
    name: "Cinematic cel",
    tagline: "Bold heroic silhouettes, two-tone shading, dramatic sunsets",
    heads: 5.2,
    outline: "#1E1424",
    outlineWidth: 5,
    shading: "cel",
    joints: false,
    pixel: false,
    palette: { sky: ["#F5AE73", "#59446D"], ground: "#4B6381", wall: "#59446D", accent: "#A52D33", accent2: "#4B6381", gold: "#D8AD48", ink: "#1E1424", paper: "#F5E3C8" },
    texture: "none",
    frame: "none",
    caption: { font: "Inter", color: "#FFFFFF", emphasis: "#D8AD48", stroke: "#120A16", band: "lower", backing: false, size: 66 },
    glow: 0.5,
  },
  collage: {
    id: "collage",
    name: "Paper collage",
    tagline: "Documentary cut-paper: torn photos, halftone, red marker, clippings",
    heads: 4.8,
    outline: "#1A1A1A",
    outlineWidth: 4,
    shading: "flat",
    joints: true,
    pixel: false,
    palette: { sky: ["#DCD2BC", "#C9BFA6"], ground: "#9E8E70", wall: "#E3D7BD", accent: "#E0372B", accent2: "#3E6E8E", gold: "#E9B949", ink: "#1A1A1A", paper: "#EFE6D2" },
    texture: "paper",
    frame: "none",
    caption: { font: "Georgia", color: "#111111", emphasis: "#E0372B", stroke: "#EFE6D2", band: "lower", backing: false, size: 62 },
    glow: 0,
  },
  chalk: {
    id: "chalk",
    name: "Math board",
    tagline: "Dark board, glowing strokes that draw on: diagrams, cycles, graphs",
    heads: 4.4,
    outline: "#F4F1EA",
    outlineWidth: 4,
    shading: "flat",
    joints: false,
    pixel: false,
    palette: { sky: ["#1C2230", "#16181D"], ground: "#262B36", wall: "#222733", accent: "#58C4DD", accent2: "#83C167", gold: "#FFE36E", ink: "#0E1014", paper: "#F4F1EA" },
    texture: "grain",
    frame: "none",
    caption: { font: "Inter", color: "#F4F1EA", emphasis: "#FFE36E", stroke: "#000000", band: "lower", backing: false, size: 62 },
    glow: 0.3,
  },
  kinetic: {
    id: "kinetic",
    name: "Kinetic type",
    tagline: "Launch-film energy: word slams, big numbers, hard cuts",
    heads: 5,
    outline: "#0A0A0C",
    outlineWidth: 5,
    shading: "cel",
    joints: false,
    pixel: false,
    palette: { sky: ["#1A1A22", "#0A0A0C"], ground: "#24242E", wall: "#2A2A36", accent: "#FF3D6E", accent2: "#3DDCFF", gold: "#C6FF3D", ink: "#0A0A0C", paper: "#F5F5F0" },
    texture: "none",
    frame: "none",
    caption: { font: "Inter", color: "#FFFFFF", emphasis: "#C6FF3D", stroke: "#000000", band: "lower", backing: false, size: 66 },
    glow: 0.2,
  },
  bhakti: {
    id: "bhakti",
    name: "Bhakti night",
    tagline: "Indigo night, full moon, golden arches, deities on clouds, folk border",
    heads: 4.6,
    outline: "#2A1626",
    outlineWidth: 4,
    shading: "flat",
    joints: false,
    pixel: false,
    palette: { sky: ["#221231", "#2C1A40"], ground: "#142E4D", wall: "#251638", accent: "#E8742A", accent2: "#24406B", gold: "#F2B33D", ink: "#221231", paper: "#F6E7C8" },
    texture: "none",
    frame: "none",
    caption: { font: "Inter", color: "#FFF6E3", emphasis: "#F2A93B", stroke: "#221231", band: "upper", backing: false, size: 56 },
    glow: 0.4,
  },
};

export const TOON_STYLE_LIST = Object.values(TOON_STYLES);
