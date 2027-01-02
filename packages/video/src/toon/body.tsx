import { seeded } from "../lib/random";
import { shade } from "./color";
import type { ToonStyle } from "./styles";

export type Organ = "gut" | "stomach" | "brain" | "blood" | "skin" | "hair" | "liver" | "heart" | "lungs";
export type OrganState = "bad" | "fixing" | "good";

/** Full-frame "inside the body" explainer, in the style's palette. */
export const BodyScene: React.FC<{ organ: Organ; state: OrganState; style: ToonStyle; W: number; H: number; frame: number; particle?: string; label?: string }> = ({ organ, state, style, W, H, frame, label }) => {
  const pal = style.palette;
  const ink = style.outline;
  const sw = Math.max(3, style.outlineWidth * 0.8);
  const cx = W / 2;
  const cy = H * 0.55;
  const R = Math.min(W, H) * 0.36;
  const bad = state === "bad";
  const good = state === "good";
  const tissue = bad ? "#C2585A" : good ? "#F09A88" : "#E07A6E";
  const particleCol = bad ? "#8A6A3A" : good ? "#7CD87A" : "#F4D06A";
  const speed = bad ? 0.3 : good ? 1.4 : 0.9;

  let organEl: React.ReactNode;
  let path: (u: number) => [number, number] = (u) => [cx + Math.cos(u * Math.PI * 2) * R * 0.6, cy + Math.sin(u * Math.PI * 2) * R * 0.6];
  switch (organ) {
    case "gut": {
      // looping intestine path
      const pts = Array.from({ length: 7 }, (_, i) => [cx + (i % 2 ? R * 0.7 : -R * 0.7), cy - R + (i * 2 * R) / 6] as [number, number]);
      const d = pts.map((p, i) => (i ? `Q${cx + (i % 2 ? R * 1.05 : -R * 1.05)} ${p[1] - R / 6} ${p[0]} ${p[1]}` : `M${p[0]} ${p[1]}`)).join(" ");
      organEl = (
        <g>
          <path d={d} fill="none" stroke={ink} strokeWidth={R * 0.34 + sw * 2} strokeLinecap="round" />
          <path d={d} fill="none" stroke={tissue} strokeWidth={R * 0.34} strokeLinecap="round" />
          <path d={d} fill="none" stroke={shade(tissue, 0.25)} strokeWidth={R * 0.1} strokeLinecap="round" opacity={0.6} />
        </g>
      );
      path = (u) => {
        const seg = Math.min(5.999, u * 6);
        const i = Math.floor(seg);
        const t = seg - i;
        const a = pts[i]!;
        const b = pts[i + 1]!;
        return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      };
      break;
    }
    case "stomach":
      organEl = <path d={`M${cx - R * 0.6} ${cy - R * 0.8} Q${cx - R * 1.1} ${cy + R * 0.2} ${cx - R * 0.2} ${cy + R * 0.85} Q${cx + R * 0.9} ${cy + R * 0.9} ${cx + R * 0.8} ${cy} Q${cx + R * 0.6} ${cy - R * 0.5} ${cx + R * 0.1} ${cy - R * 0.3} Q${cx - R * 0.2} ${cy - R * 0.5} ${cx - R * 0.3} ${cy - R * 0.85} Z`} fill={tissue} stroke={ink} strokeWidth={sw * 1.4} />;
      break;
    case "brain":
      organEl = (
        <g>
          <path d={`M${cx - R} ${cy} C${cx - R * 1.1} ${cy - R * 0.9} ${cx + R * 0.6} ${cy - R * 1.1} ${cx + R} ${cy - R * 0.2} C${cx + R * 1.1} ${cy + R * 0.6} ${cx + R * 0.2} ${cy + R * 0.8} ${cx - R * 0.2} ${cy + R * 0.6} C${cx - R * 0.8} ${cy + R * 0.7} ${cx - R * 1.05} ${cy + R * 0.4} ${cx - R} ${cy} Z`} fill={bad ? "#B9A0AE" : "#F2B5C4"} stroke={ink} strokeWidth={sw * 1.4} />
          {[-0.5, 0, 0.45].map((k, i) => <path key={i} d={`M${cx + k * R} ${cy - R * 0.6} q${R * 0.2} ${R * 0.3} 0 ${R * 0.6} q${-R * 0.2} ${R * 0.3} 0 ${R * 0.5}`} fill="none" stroke={shade("#F2B5C4", -0.3)} strokeWidth={sw} />)}
        </g>
      );
      break;
    case "skin":
    case "hair":
      organEl = (
        <g>
          <rect x={0} y={cy - R * 0.2} width={W} height={R * 0.5} fill={bad ? "#D9A27A" : "#F2C29A"} stroke={ink} strokeWidth={sw} />
          <rect x={0} y={cy + R * 0.3} width={W} height={R * 0.7} fill="#F6D7B5" stroke={ink} strokeWidth={sw} />
          {organ === "hair" && Array.from({ length: 6 }, (_, i) => <path key={i} d={`M${W * (0.12 + i * 0.15)} ${cy + R * 0.5} V${cy - R * (good ? 1.2 : bad ? 0.4 : 0.8)}`} stroke={bad ? "#7A6A5A" : "#2A1A12"} strokeWidth={sw * 2.2} strokeLinecap="round" />)}
          {organ === "skin" && bad && Array.from({ length: 8 }, (_, i) => <circle key={i} cx={W * seeded(i)} cy={cy} r={10} fill="#A0522D" opacity={0.6} />)}
        </g>
      );
      path = (u) => [u * W, cy + R * 0.6 + Math.sin(u * 20) * 20];
      break;
    case "liver":
      organEl = <path d={`M${cx - R} ${cy - R * 0.3} Q${cx - R * 0.2} ${cy - R * 0.9} ${cx + R} ${cy - R * 0.5} Q${cx + R * 0.6} ${cy + R * 0.6} ${cx - R * 0.2} ${cy + R * 0.5} Q${cx - R * 1.1} ${cy + R * 0.3} ${cx - R} ${cy - R * 0.3} Z`} fill={bad ? "#8C4A3A" : "#B5523E"} stroke={ink} strokeWidth={sw * 1.4} />;
      break;
    case "heart":
      organEl = <path transform={`translate(${cx} ${cy}) scale(${1 + Math.sin(frame / (bad ? 3 : 6)) * 0.05})`} d={`M0 ${R * 0.8} C${-R * 1.3} 0 ${-R * 0.8} ${-R * 1.1} 0 ${-R * 0.4} C${R * 0.8} ${-R * 1.1} ${R * 1.3} 0 0 ${R * 0.8} Z`} fill={tissue} stroke={ink} strokeWidth={sw * 1.4} />;
      break;
    case "lungs":
      organEl = <g>{[-1, 1].map((s) => <path key={s} transform={`translate(${cx + s * R * 0.45} ${cy}) scale(${1 + Math.sin(frame / 10) * 0.04})`} d={`M0 ${-R * 0.8} Q${s * R * 0.7} ${-R * 0.6} ${s * R * 0.6} ${R * 0.6} Q0 ${R * 0.9} ${-s * R * 0.1} ${R * 0.4} Z`} fill={bad ? "#9C8C8C" : "#F2A1A8"} stroke={ink} strokeWidth={sw * 1.4} />)}</g>;
      break;
    case "blood":
    default:
      organEl = (
        <g>
          <rect x={0} y={cy - R * 0.45} width={W} height={R * 0.9} fill={shade(tissue, -0.2)} stroke={ink} strokeWidth={sw * 1.4} />
          <rect x={0} y={cy - R * 0.35} width={W} height={R * 0.7} fill={bad ? "#6A1520" : "#8E1622"} />
        </g>
      );
      path = (u) => [u * W, cy + Math.sin(u * 9) * R * 0.15];
  }

  const n = good ? 34 : bad ? 22 : 30;
  const labelText = label ? label.toUpperCase() : { bad: "BLOCKED", fixing: "FIXING", good: "HEALTHY" }[state];
  return (
    <g>
      <rect width={W} height={H} fill={shade(pal.sky[1], -0.55)} />
      <circle cx={cx} cy={cy} r={R * 1.5} fill={good ? "#3DDC84" : bad ? "#FF4D5E" : pal.gold} opacity={0.12 + 0.05 * Math.sin(frame / 8)} />
      {organEl}
      {Array.from({ length: n }, (_, i) => {
        const u = (seeded(i) + (frame * 0.006 * speed * (0.7 + seeded(i + 4) * 0.6))) % 1;
        const [x, y] = path(u);
        // bad: particles bunch into a clog; fixing: gel blobs + water drops; good: smooth flow
        const clog = bad && u > 0.55 && u < 0.75;
        const r = (good ? 16 : bad ? (clog ? 24 : 13) : 15) * (Math.min(W, H) / 1080);
        return (
          <g key={i}>
            <circle cx={x + (seeded(i + 9) - 0.5) * 26} cy={y + (seeded(i + 19) - 0.5) * 26} r={r} fill={particleCol} stroke={ink} strokeWidth={3} />
            {state === "fixing" && i % 3 === 0 && <circle cx={x + 30} cy={y - 20} r={r * 0.6} fill="#8FD0F5" stroke={ink} strokeWidth={2} opacity={0.9} />}
          </g>
        );
      })}
      {bad && (() => { const [x, y] = path(0.65); return <circle cx={x} cy={y} r={R * 0.22 * (1 + Math.sin(frame / 5) * 0.05)} fill="none" stroke="#FF4D5E" strokeWidth={8} strokeDasharray="18 12" />; })()}
      <g transform={`translate(${W / 2} ${cy + R * 1.25})`}>
        <rect x={-150} y={-38} width={300} height={76} rx={38} fill={good ? "#3DDC84" : bad ? "#FF4D5E" : pal.gold} stroke={ink} strokeWidth={4} />
        <text y={16} textAnchor="middle" fontFamily="Inter" fontWeight={900} fontSize={42} fill="#fff">{labelText}</text>
      </g>
    </g>
  );
};
