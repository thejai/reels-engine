import { staticFile } from "remotion";

/** Absolute URLs (files the worker serves for this reel) pass through; bundled paths go through staticFile. */
export const asset = (p: string) => (/^https?:\/\//.test(p) ? p : staticFile(p));
