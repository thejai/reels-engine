import { AbsoluteFill, useCurrentFrame } from "remotion";
import { Character, POSES, type Look } from "./rig";
import { TOON_STYLE_LIST } from "./styles";
import { PLACES, PlaceBackdrop } from "./places";

const papa: Look = { skin: "#C98A5E", hair: "bald", hairColor: "#9A958F", top: "#8B3A22", bottom: "#E9E2D6", pattern: "dots", glasses: true, moustache: true };
const beti: Look = { skin: "#D9A27A", hair: "ponytail", hairColor: "#2A1A12", top: "#D6336C", bottom: "#3B4A8C", bindi: true, dupatta: "#F4C430", scale: 0.86 };

/** Dev sheet: every style side by side (2 characters, different poses). */
export const TestSheet: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: "#222", flexDirection: "row", flexWrap: "wrap" }}>
      {TOON_STYLE_LIST.map((s) => (
        <svg key={s.id} width={1080 / 4} height={1920 / 2} viewBox="0 0 1080 1920" style={{ background: `linear-gradient(${s.palette.sky[0]}, ${s.palette.sky[1]})` }}>
          <rect y={1500} width={1080} height={420} fill={s.palette.ground} />
          <g transform="translate(330 1560)">
            <Character look={papa} style={s} pose={POSES.think} expression="worried" frame={frame} />
          </g>
          <g transform="translate(760 1560)">
            <Character look={beti} style={s} pose={POSES.wave} expression="happy" frame={frame} />
          </g>
          <text x={540} y={120} textAnchor="middle" fontSize={80} fill="#fff" fontFamily="Inter" fontWeight={800}>{s.name}</text>
        </svg>
      ))}
    </AbsoluteFill>
  );
};

/** Dev sheet: every real-world place, in one style. */
export const PlaceSheet: React.FC<{ style?: string; time?: "day" | "night" | "sunset"; only?: string[] }> = ({ style = "cel", time = "day", only }) => {
  const frame = useCurrentFrame();
  const s = TOON_STYLE_LIST.find((x) => x.id === style) ?? TOON_STYLE_LIST[0]!;
  return (
    <AbsoluteFill style={{ background: "#222", flexDirection: "row", flexWrap: "wrap" }}>
      {PLACES.filter((p) => !only || only.includes(p)).map((p) => (
        <svg key={p} width={only ? 1080 / only.length : 1080 / 5} height={only ? 1920 / only.length : 1920 / 3} viewBox="0 0 1080 1920">
          <PlaceBackdrop place={p} time={time} style={s} W={1080} H={1920} frame={frame} />
          <text x={540} y={140} textAnchor="middle" fontSize={90} fill="#fff" stroke="#000" strokeWidth={6} paintOrder="stroke" fontFamily="Inter" fontWeight={800}>{p}</text>
        </svg>
      ))}
    </AbsoluteFill>
  );
};
