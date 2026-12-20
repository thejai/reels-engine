import { seeded } from "../lib/random";
import { shade } from "./color";
import { PLACES, PlaceBackdrop, type PlaceId } from "./places";
import type { ToonStyle } from "./styles";

export type SetId = "home" | "kitchen" | "bedroom" | "bathroom" | "office" | "clinic" | "street" | "park" | "gym" | "temple" | "palace" | "night-sky" | "abstract" | PlaceId;
export type TimeOfDay = "day" | "night" | "sunset";

type P = { set: SetId; time: TimeOfDay; style: ToonStyle; W: number; H: number; frame: number };

/** Background for a shot, drawn in the style's palette. Ground line at 78% height. */
export const SetBackdrop: React.FC<P> = ({ set, time, style, W, H, frame }) => {
  if ((PLACES as readonly string[]).includes(set)) return <PlaceBackdrop place={set as PlaceId} time={time} style={style} W={W} H={H} frame={frame} />;
  const pal = style.palette;
  const gy = H * 0.78;
  const ink = style.outline;
  const sw = Math.max(2, style.outlineWidth * 0.6);
  const night = time === "night";
  const sunset = time === "sunset" || style.id === "cel";
  const wall = night ? shade(pal.wall, -0.45) : pal.wall;
  const indoor = ["home", "kitchen", "bedroom", "bathroom", "office", "clinic", "gym", "palace"].includes(set);
  const skyTop = night ? "#0B1026" : sunset ? pal.sky[0] : pal.sky[0];
  const skyBot = night ? "#26305A" : sunset ? pal.sky[1] : pal.sky[1];

  const windowEl = (x: number, y: number, w: number, h: number) => (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={style.id === "puppet" ? 18 : 8} fill={night ? "#1A2550" : "#BFE3F5"} stroke={ink} strokeWidth={sw * 1.5} />
      {night ? (
        <circle cx={x + w * 0.7} cy={y + h * 0.3} r={w * 0.1} fill="#F7EFC8" />
      ) : (
        <circle cx={x + w * 0.72} cy={y + h * 0.32} r={w * 0.12} fill="#FFE08A" />
      )}
      <path d={`M${x + w / 2} ${y} V${y + h} M${x} ${y + h / 2} H${x + w}`} stroke={ink} strokeWidth={sw} />
    </g>
  );
  const plant = (x: number) => (
    <g>
      {[-1, 0, 1].map((k) => (
        <ellipse key={k} cx={x + k * 34} cy={gy - 190 - Math.abs(k) * -30} rx={34} ry={80} transform={`rotate(${k * 25} ${x + k * 34} ${gy - 170})`} fill={pal.accent2} stroke={ink} strokeWidth={sw} />
      ))}
      <path d={`M${x - 55} ${gy - 120} H${x + 55} L${x + 42} ${gy} H${x - 42} Z`} fill={pal.accent} stroke={ink} strokeWidth={sw} />
    </g>
  );
  const lamp = (x: number, y: number, glow = 1) => (
    <g>
      <circle cx={x} cy={y} r={140 * glow} fill="url(#lampGlow)" opacity={style.glow * (0.7 + 0.3 * Math.sin(frame / 7 + x))} />
      <path d={`M${x - 26} ${y + 30} L${x + 26} ${y + 30} L${x + 14} ${y + 60} H${x - 14} Z`} fill={pal.gold} stroke={ink} strokeWidth={sw} />
      <ellipse cx={x} cy={y + 18 - Math.sin(frame / 4 + x) * 3} rx={10} ry={22} fill="#FFD27A" />
    </g>
  );

  const indoorRoom = (extra: React.ReactNode) => (
    <g>
      <rect width={W} height={gy} fill={`url(#wallGrad)`} />
      {/* wainscot */}
      <rect y={gy - H * 0.12} width={W} height={H * 0.12} fill={shade(wall, -0.12)} />
      <rect y={gy - H * 0.122} width={W} height={10} fill={shade(wall, 0.15)} />
      <rect y={gy} width={W} height={H - gy} fill={night ? shade(pal.ground, -0.4) : pal.ground} />
      {Array.from({ length: 8 }, (_, i) => (
        <path key={i} d={`M${(i / 8) * W * 1.6 - W * 0.3} ${H} L${W / 2 + (i - 4) * W * 0.05} ${gy}`} stroke={shade(pal.ground, -0.18)} strokeWidth={3} />
      ))}
      {extra}
    </g>
  );

  let body: React.ReactNode;
  switch (set) {
    case "kitchen":
      body = indoorRoom(
        <g>
          {windowEl(W * 0.58, H * 0.16, W * 0.3, H * 0.17)}
          <rect x={W * 0.05} y={gy - H * 0.2} width={W * 0.9} height={H * 0.2} fill={shade(pal.accent, -0.1)} stroke={ink} strokeWidth={sw} />
          <rect x={W * 0.05} y={gy - H * 0.215} width={W * 0.9} height={H * 0.02} fill={pal.paper} stroke={ink} strokeWidth={sw} />
          {Array.from({ length: 4 }, (_, i) => (
            <rect key={i} x={W * (0.08 + i * 0.22)} y={gy - H * 0.18} width={W * 0.18} height={H * 0.15} rx={6} fill="none" stroke={ink} strokeWidth={sw * 0.8} />
          ))}
          <rect x={W * 0.08} y={H * 0.14} width={W * 0.4} height={H * 0.08} fill={shade(pal.wall, -0.2)} stroke={ink} strokeWidth={sw} />
          {[0, 1, 2].map((i) => (
            <circle key={i} cx={W * (0.14 + i * 0.12)} cy={H * 0.25} r={W * 0.035} fill={pal.gold} stroke={ink} strokeWidth={sw} />
          ))}
        </g>,
      );
      break;
    case "bedroom":
      body = indoorRoom(
        <g>
          {windowEl(W * 0.12, H * 0.14, W * 0.28, H * 0.18)}
          <rect x={W * 0.45} y={gy - H * 0.16} width={W * 0.5} height={H * 0.1} rx={14} fill={pal.paper} stroke={ink} strokeWidth={sw} />
          <rect x={W * 0.45} y={gy - H * 0.2} width={W * 0.06} height={H * 0.2} fill={shade(pal.accent, -0.2)} stroke={ink} strokeWidth={sw} />
          <rect x={W * 0.6} y={gy - H * 0.13} width={W * 0.35} height={H * 0.08} rx={10} fill={pal.accent2} stroke={ink} strokeWidth={sw} />
          <ellipse cx={W * 0.53} cy={gy - H * 0.165} rx={W * 0.05} ry={H * 0.018} fill="#fff" stroke={ink} strokeWidth={sw} />
        </g>,
      );
      break;
    case "bathroom":
      body = indoorRoom(
        <g>
          {Array.from({ length: 30 }, (_, i) => (
            <rect key={i} x={(i % 6) * (W / 6)} y={Math.floor(i / 6) * (gy / 5)} width={W / 6} height={gy / 5} fill="none" stroke={shade(wall, -0.08)} strokeWidth={3} />
          ))}
          <rect x={W * 0.55} y={gy - H * 0.42} width={W * 0.3} height={H * 0.42} rx={8} fill={shade(pal.accent, -0.15)} stroke={ink} strokeWidth={sw * 1.4} />
          <circle cx={W * 0.6} cy={gy - H * 0.21} r={12} fill={pal.gold} />
          <rect x={W * 0.12} y={H * 0.2} width={W * 0.22} height={H * 0.14} rx={W * 0.11} fill="#D9EEF7" stroke={ink} strokeWidth={sw} />
        </g>,
      );
      break;
    case "office":
      body = indoorRoom(
        <g>
          {windowEl(W * 0.08, H * 0.12, W * 0.38, H * 0.22)}
          {windowEl(W * 0.54, H * 0.12, W * 0.38, H * 0.22)}
          <rect x={W * 0.1} y={gy - H * 0.11} width={W * 0.8} height={H * 0.025} fill={shade(pal.accent, -0.3)} stroke={ink} strokeWidth={sw} />
        </g>,
      );
      break;
    case "clinic":
      body = indoorRoom(
        <g>
          <rect x={W * 0.1} y={H * 0.14} width={W * 0.3} height={H * 0.16} rx={10} fill="#fff" stroke={ink} strokeWidth={sw} />
          <path d={`M${W * 0.25} ${H * 0.17} V${H * 0.27} M${W * 0.2} ${H * 0.22} H${W * 0.3}`} stroke={pal.accent} strokeWidth={22} strokeLinecap="round" />
          {plant(W * 0.85)}
        </g>,
      );
      break;
    case "gym":
      body = indoorRoom(
        <g>
          {windowEl(W * 0.1, H * 0.12, W * 0.8, H * 0.16)}
          <rect x={W * 0.65} y={gy - H * 0.05} width={W * 0.25} height={H * 0.02} rx={8} fill={ink} />
        </g>,
      );
      break;
    case "palace":
      body = indoorRoom(
        <g>
          {[0.08, 0.38, 0.68].map((x) => (
            <g key={x}>
              <path d={`M${W * x} ${gy - H * 0.12} V${H * 0.3} Q${W * (x + 0.12)} ${H * 0.1} ${W * (x + 0.24)} ${H * 0.3} V${gy - H * 0.12}`} fill={shade(wall, -0.25)} stroke={pal.gold} strokeWidth={sw * 1.6} />
            </g>
          ))}
          {lamp(W * 0.25, H * 0.4)}
          {lamp(W * 0.75, H * 0.4)}
        </g>,
      );
      break;
    case "temple":
      body = (
        <g>
          <rect width={W} height={gy} fill="url(#skyGrad)" />
          {stars(night || style.id === "folk" || style.id === "diorama", W, gy, frame)}
          <path d={`M${W * 0.2} ${gy} V${H * 0.42} L${W * 0.5} ${H * 0.2} L${W * 0.8} ${H * 0.42} V${gy} Z`} fill={shade(pal.wall, 0.1)} stroke={ink} strokeWidth={sw} />
          <path d={`M${W * 0.4} ${gy} V${H * 0.56} Q${W * 0.5} ${H * 0.46} ${W * 0.6} ${H * 0.56} V${gy} Z`} fill={shade(pal.wall, -0.4)} stroke={pal.gold} strokeWidth={sw} />
          <path d={`M${W * 0.5} ${H * 0.2} V${H * 0.14}`} stroke={pal.gold} strokeWidth={8} />
          <path d={`M${W * 0.5} ${H * 0.14} L${W * 0.56} ${H * 0.16} L${W * 0.5} ${H * 0.18}`} fill={pal.accent} />
          <rect y={gy} width={W} height={H - gy} fill={pal.ground} />
          {lamp(W * 0.3, gy - 70)}
          {lamp(W * 0.7, gy - 70)}
        </g>
      );
      break;
    case "street":
    case "park":
      body = (
        <g>
          <rect width={W} height={gy} fill="url(#skyGrad)" />
          {stars(night, W, gy, frame)}
          {!night && <circle cx={W * 0.78} cy={H * 0.18} r={W * 0.07} fill={sunset ? "#FFD08A" : "#FFE69A"} opacity={0.95} />}
          {night && <circle cx={W * 0.78} cy={H * 0.16} r={W * 0.05} fill="#F7EFC8" />}
          {set === "street"
            ? Array.from({ length: 7 }, (_, i) => {
                const bw = W * 0.16;
                const bh = H * (0.18 + seeded(i) * 0.22);
                const x = i * W * 0.15 - W * 0.04;
                return (
                  <g key={i}>
                    <rect x={x} y={gy - bh} width={bw} height={bh} fill={shade(i % 2 ? pal.wall : pal.accent2, night ? -0.5 : -0.05)} stroke={ink} strokeWidth={sw} />
                    {Array.from({ length: 6 }, (_, j) => (
                      <rect key={j} x={x + 14 + (j % 2) * (bw / 2)} y={gy - bh + 20 + Math.floor(j / 2) * 60} width={bw / 2 - 28} height={34} fill={night && seeded(i * 7 + j) > 0.4 ? "#FFD27A" : shade(pal.paper, -0.1)} />
                    ))}
                  </g>
                );
              })
            : [0.12, 0.35, 0.82].map((x, i) => (
                <g key={i}>
                  <rect x={W * x - 14} y={gy - H * 0.16} width={28} height={H * 0.16} fill={shade(pal.ground, -0.4)} />
                  <circle cx={W * x} cy={gy - H * 0.2} r={W * (0.09 + seeded(i) * 0.04)} fill={night ? shade(pal.accent2, -0.5) : pal.accent2} stroke={ink} strokeWidth={sw} />
                </g>
              ))}
          <rect y={gy} width={W} height={H - gy} fill={set === "street" ? shade(pal.ink, 0.25) : night ? shade(pal.ground, -0.4) : pal.ground} />
          {set === "street" && Array.from({ length: 6 }, (_, i) => <rect key={i} x={i * W * 0.2 - ((frame * 4) % (W * 0.2))} y={gy + (H - gy) * 0.45} width={W * 0.1} height={10} fill={pal.paper} opacity={0.7} />)}
        </g>
      );
      break;
    case "night-sky":
      body = (
        <g>
          <rect width={W} height={H} fill="url(#skyGrad)" />
          {stars(true, W, H, frame)}
          <circle cx={W * 0.7} cy={H * 0.2} r={W * 0.08} fill={pal.paper} />
          <path d={`M0 ${gy} Q${W * 0.25} ${gy - H * 0.06} ${W * 0.5} ${gy} T${W} ${gy} V${H} H0 Z`} fill={pal.ground} stroke={ink} strokeWidth={sw} />
        </g>
      );
      break;
    case "abstract":
      body = (
        <g>
          <rect width={W} height={H} fill="url(#skyGrad)" />
          {Array.from({ length: 14 }, (_, i) => (
            <circle key={i} cx={seeded(i) * W} cy={(seeded(i + 30) * H + frame * (1 + seeded(i + 5) * 2)) % H} r={20 + seeded(i + 9) * 70} fill={i % 2 ? pal.accent : pal.gold} opacity={0.12} />
          ))}
        </g>
      );
      break;
    default:
      body = indoorRoom(
        <g>
          {windowEl(W * 0.1, H * 0.14, W * 0.3, H * 0.18)}
          <rect x={W * 0.58} y={H * 0.16} width={W * 0.28} height={H * 0.14} fill={pal.paper} stroke={pal.gold} strokeWidth={sw * 2} />
          <path d={`M${W * 0.6} ${H * 0.28} L${W * 0.68} ${H * 0.2} L${W * 0.74} ${H * 0.25} L${W * 0.8} ${H * 0.19} L${W * 0.84} ${H * 0.28} Z`} fill={pal.accent2} />
          {/* sofa */}
          <rect x={W * 0.52} y={gy - H * 0.13} width={W * 0.44} height={H * 0.13} rx={30} fill={pal.accent} stroke={ink} strokeWidth={sw} />
          <rect x={W * 0.5} y={gy - H * 0.09} width={W * 0.48} height={H * 0.07} rx={30} fill={shade(pal.accent, -0.15)} stroke={ink} strokeWidth={sw} />
          {plant(W * 0.1)}
        </g>,
      );
  }

  return (
    <g>
      <defs>
        <linearGradient id="wallGrad" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={shade(wall, 0.08)} />
          <stop offset="1" stopColor={shade(wall, -0.08)} />
        </linearGradient>
        <linearGradient id="skyGrad" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={skyTop} />
          <stop offset="1" stopColor={skyBot} />
        </linearGradient>
        <radialGradient id="lampGlow">
          <stop offset="0" stopColor="#FFD98A" stopOpacity={0.9} />
          <stop offset="1" stopColor="#FFD98A" stopOpacity={0} />
        </radialGradient>
      </defs>
      {body}
      {night && indoor && <rect width={W} height={H} fill="#0A0F2A" opacity={0.25} />}
    </g>
  );
};

function stars(on: boolean, W: number, H: number, frame: number) {
  if (!on) return null;
  return Array.from({ length: 40 }, (_, i) => (
    <circle key={i} cx={seeded(i) * W} cy={seeded(i + 40) * H * 0.7} r={2 + seeded(i + 80) * 4} fill="#FFF6D8" opacity={0.4 + 0.6 * Math.abs(Math.sin(frame / 20 + i))} />
  ));
}
