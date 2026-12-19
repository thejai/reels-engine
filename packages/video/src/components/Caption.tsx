import type { CSSProperties } from "react";
import { spring, useCurrentFrame, useVideoConfig } from "remotion";
import { theme } from "../lib/theme";

type Token = { word: string; highlight: boolean } | { lineBreak: true };

/** `*word*` or `*several words*` marks highlighted text; `\n` forces a line break. */
export function parseCaption(text: string): Token[] {
  const tokens: Token[] = [];
  let inHighlight = false;
  for (const line of text.split("\n").map((l, i) => ({ l, i }))) {
    if (line.i > 0) tokens.push({ lineBreak: true });
    for (const raw of line.l.split(/\s+/).filter(Boolean)) {
      let word = raw;
      const opens = word.startsWith("*");
      if (opens) {
        inHighlight = true;
        word = word.slice(1);
      }
      const closes = word.endsWith("*") || word.match(/\*[.,!?:]+$/) !== null;
      word = word.replace(/\*(?=[.,!?:]*$)/, "");
      tokens.push({ word, highlight: inHighlight });
      if (closes) inHighlight = false;
    }
  }
  return tokens;
}

type Props = {
  text: string;
  delay?: number;
  stagger?: number;
  fontSize?: number;
  weight?: number;
  color?: string;
  highlightColor?: string;
  align?: "center" | "left";
  style?: CSSProperties;
};

export const Caption: React.FC<Props> = ({
  text,
  delay = 0,
  stagger = 3,
  fontSize = 76,
  weight = 800,
  color = theme.white,
  highlightColor = theme.yellow,
  align = "center",
  style,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const tokens = parseCaption(text);
  let wordIndex = 0;

  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        justifyContent: align === "center" ? "center" : "flex-start",
        columnGap: "0.27em",
        rowGap: "0.08em",
        fontFamily: theme.font,
        fontSize,
        fontWeight: weight,
        lineHeight: 1.12,
        letterSpacing: "-0.02em",
        color,
        textShadow: "0 6px 24px rgba(0,0,0,0.45)",
        ...style,
      }}
    >
      {tokens.map((t, i) => {
        if ("lineBreak" in t) return <div key={i} style={{ flexBasis: "100%", height: 0 }} />;
        const p = spring({
          frame: frame - delay - wordIndex++ * stagger,
          fps,
          config: { damping: 14, stiffness: 180, mass: 0.6 },
        });
        return (
          <span
            key={i}
            style={{
              display: "inline-block",
              opacity: Math.min(1, p * 1.4),
              transform: `translateY(${(1 - p) * 28}px) scale(${0.85 + p * 0.15})`,
              color: t.highlight ? highlightColor : undefined,
            }}
          >
            {t.word}
          </span>
        );
      })}
    </div>
  );
};
