import { Img } from "remotion";
import { seeded } from "../lib/random";
import { shade } from "./color";
import type { ToonStyle } from "./styles";

export type PropKind =
  | "product" | "glass" | "fizz-glass" | "plate" | "phone" | "clock" | "laptop" | "bottle" | "pills" | "fruit" | "tea"
  | "heart" | "zzz" | "sparkles" | "check" | "cross" | "arrow-up" | "arrow-down" | "money" | "sweat" | "lightning" | "question" | "exclaim"
  | "table" | "diya" | "bell" | "lotus" | "om" | "flag" | "book" | "globe" | "pin" | "fire" | "boat" | "crown" | "sword" | "scroll" | "camera" | "rocket" | "atom" | "dna" | "brain-icon";

type P = { kind: PropKind; style: ToonStyle; frame: number; size: number; productSrc?: string; label?: string };

/** A prop centred on (0,0), `size` px tall. */
export const Prop: React.FC<P> = ({ kind, style, frame, size, productSrc, label }) => {
  const ink = style.outline;
  const sw = Math.max(3, style.outlineWidth * 0.8);
  const pal = style.palette;
  const s = size;
  switch (kind) {
    case "product":
      return productSrc ? (
        <g>
          <ellipse cx={0} cy={s * 0.48} rx={s * 0.35} ry={s * 0.05} fill="#000" opacity={0.25} />
          {/* product photo on a framed card, so any shop photo (with its own background) sits well in the scene */}
          <rect x={-s * 0.47} y={-s * 0.47} width={s * 0.94} height={s * 0.94} rx={s * 0.08} fill={style.palette.paper} stroke={ink} strokeWidth={sw * 1.4} />
          <foreignObject x={-s * 0.42} y={-s * 0.42} width={s * 0.84} height={s * 0.84}>
            <Img src={productSrc} style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: s * 0.05 }} />
          </foreignObject>
        </g>
      ) : null;
    case "glass":
    case "fizz-glass": {
      const fizz = kind === "fizz-glass";
      return (
        <g>
          <path d={`M${-s * 0.28} ${-s * 0.5} L${s * 0.28} ${-s * 0.5} L${s * 0.22} ${s * 0.5} L${-s * 0.22} ${s * 0.5} Z`} fill="#DDF1FB" fillOpacity={0.55} stroke={ink} strokeWidth={sw} />
          <path d={`M${-s * 0.26} ${-s * 0.2} L${s * 0.26} ${-s * 0.2} L${s * 0.22} ${s * 0.48} L${-s * 0.22} ${s * 0.48} Z`} fill={fizz ? shade(pal.accent, 0.2) : "#8FD0F5"} opacity={0.85} />
          {fizz && Array.from({ length: 12 }, (_, i) => <circle key={i} cx={(seeded(i) - 0.5) * s * 0.4} cy={s * 0.45 - ((frame * (2 + seeded(i + 3) * 3) + i * 13) % (s * 0.7))} r={3 + seeded(i + 7) * 5} fill="#fff" opacity={0.8} />)}
          <path d={`M${-s * 0.18} ${-s * 0.42} L${-s * 0.14} ${s * 0.38}`} stroke="#fff" strokeWidth={sw} opacity={0.6} strokeLinecap="round" />
        </g>
      );
    }
    case "tea":
      return (
        <g>
          {[0, 1].map((i) => <path key={i} d={`M${(i - 0.5) * s * 0.2} ${-s * 0.5} q${-s * 0.08} ${-s * 0.12} 0 ${-s * 0.24}`} stroke="#fff" strokeWidth={sw} fill="none" opacity={0.5 + 0.4 * Math.sin(frame / 6 + i)} />)}
          <path d={`M${-s * 0.3} ${-s * 0.35} H${s * 0.3} L${s * 0.24} ${s * 0.4} H${-s * 0.24} Z`} fill="#F4F1EC" stroke={ink} strokeWidth={sw} />
          <path d={`M${s * 0.3} ${-s * 0.2} q${s * 0.2} 0 ${s * 0.18} ${s * 0.2} q-${s * 0.02} ${s * 0.15} -${s * 0.2} ${s * 0.15}`} fill="none" stroke={ink} strokeWidth={sw} />
          <ellipse cx={0} cy={-s * 0.33} rx={s * 0.28} ry={s * 0.05} fill="#B07A4F" />
        </g>
      );
    case "plate":
      return (
        <g>
          <ellipse cx={0} cy={0} rx={s * 0.6} ry={s * 0.22} fill="#E9EEF2" stroke={ink} strokeWidth={sw} />
          <ellipse cx={-s * 0.22} cy={-s * 0.02} rx={s * 0.18} ry={s * 0.07} fill="#E2B97A" stroke={ink} strokeWidth={sw * 0.6} />
          <ellipse cx={s * 0.12} cy={-s * 0.05} rx={s * 0.12} ry={s * 0.05} fill="#E0A630" stroke={ink} strokeWidth={sw * 0.6} />
          <ellipse cx={s * 0.3} cy={s * 0.05} rx={s * 0.1} ry={s * 0.045} fill={pal.accent2} stroke={ink} strokeWidth={sw * 0.6} />
        </g>
      );
    case "phone":
      return (
        <g>
          <rect x={-s * 0.26} y={-s * 0.5} width={s * 0.52} height={s} rx={s * 0.07} fill="#111" stroke={ink} strokeWidth={sw} />
          <rect x={-s * 0.22} y={-s * 0.44} width={s * 0.44} height={s * 0.86} rx={s * 0.04} fill="#9FD0FF" />
          <rect x={-s * 0.18} y={-s * 0.36 + ((frame * 2) % (s * 0.4))} width={s * 0.36} height={s * 0.14} rx={8} fill="#fff" opacity={0.85} />
        </g>
      );
    case "clock":
      return (
        <g>
          <circle r={s * 0.5} fill={pal.paper} stroke={ink} strokeWidth={sw * 1.4} />
          {Array.from({ length: 12 }, (_, i) => <rect key={i} x={-3} y={-s * 0.45} width={6} height={s * 0.08} fill={ink} transform={`rotate(${i * 30})`} />)}
          <rect x={-5} y={-s * 0.36} width={10} height={s * 0.36} rx={5} fill={ink} transform={`rotate(${frame * 4})`} />
          <rect x={-6} y={-s * 0.24} width={12} height={s * 0.24} rx={6} fill={pal.accent} transform={`rotate(${120 + frame * 0.3})`} />
          <circle r={8} fill={pal.accent} />
        </g>
      );
    case "laptop":
      return (
        <g>
          <rect x={-s * 0.5} y={-s * 0.45} width={s} height={s * 0.62} rx={10} fill="#2B2F3A" stroke={ink} strokeWidth={sw} />
          <rect x={-s * 0.44} y={-s * 0.39} width={s * 0.88} height={s * 0.5} fill="#9FD0FF" />
          <path d={`M${-s * 0.6} ${s * 0.17} H${s * 0.6} L${s * 0.5} ${s * 0.27} H${-s * 0.5} Z`} fill="#3A3F4C" stroke={ink} strokeWidth={sw} />
        </g>
      );
    case "bottle":
      return (
        <g>
          <rect x={-s * 0.18} y={-s * 0.38} width={s * 0.36} height={s * 0.88} rx={s * 0.12} fill="#BFE6FF" fillOpacity={0.8} stroke={ink} strokeWidth={sw} />
          <rect x={-s * 0.1} y={-s * 0.5} width={s * 0.2} height={s * 0.14} rx={6} fill={pal.accent} stroke={ink} strokeWidth={sw} />
        </g>
      );
    case "pills":
      return (
        <g>
          {[-1, 0, 1].map((k) => <rect key={k} x={k * s * 0.32 - s * 0.14} y={-s * 0.1} width={s * 0.28} height={s * 0.16} rx={s * 0.08} fill={k ? pal.accent : "#fff"} stroke={ink} strokeWidth={sw} transform={`rotate(${k * 20} ${k * s * 0.32} 0)`} />)}
        </g>
      );
    case "fruit":
      return (
        <g>
          <circle cx={-s * 0.18} cy={0} r={s * 0.24} fill="#E34B3A" stroke={ink} strokeWidth={sw} />
          <circle cx={s * 0.2} cy={s * 0.05} r={s * 0.22} fill="#F2A33A" stroke={ink} strokeWidth={sw} />
          <path d={`M${-s * 0.18} ${-s * 0.22} q${s * 0.06} ${-s * 0.15} ${s * 0.16} ${-s * 0.14}`} stroke={pal.accent2} strokeWidth={sw * 1.5} fill="none" />
        </g>
      );
    case "heart":
      return <path d={`M0 ${s * 0.4} C${-s * 0.6} 0 ${-s * 0.4} ${-s * 0.5} 0 ${-s * 0.2} C${s * 0.4} ${-s * 0.5} ${s * 0.6} 0 0 ${s * 0.4} Z`} fill="#E5484D" stroke={ink} strokeWidth={sw} transform={`scale(${1 + Math.sin(frame / 4) * 0.06})`} />;
    case "zzz":
      return (
        <g fill={pal.paper} stroke={ink} strokeWidth={sw * 0.6} fontFamily="Inter" fontWeight={900}>
          {[0, 1, 2].map((i) => <text key={i} x={i * s * 0.25} y={-i * s * 0.28 - ((frame * 0.8) % 20)} fontSize={s * (0.3 + i * 0.12)} opacity={0.5 + 0.5 * Math.sin(frame / 8 + i)}>Z</text>)}
        </g>
      );
    case "sparkles":
      return (
        <g>
          {[0, 1, 2, 3].map((i) => {
            const a = (i / 4) * Math.PI * 2 + frame / 30;
            const r = s * 0.4;
            const k = 0.6 + 0.4 * Math.abs(Math.sin(frame / 6 + i));
            return <path key={i} transform={`translate(${Math.cos(a) * r} ${Math.sin(a) * r}) scale(${k})`} d={`M0 ${-s * 0.15} Q${s * 0.02} ${-s * 0.02} ${s * 0.15} 0 Q${s * 0.02} ${s * 0.02} 0 ${s * 0.15} Q${-s * 0.02} ${s * 0.02} ${-s * 0.15} 0 Q${-s * 0.02} ${-s * 0.02} 0 ${-s * 0.15} Z`} fill={pal.gold} />;
          })}
        </g>
      );
    case "check":
    case "cross":
      return (
        <g>
          <circle r={s * 0.5} fill={kind === "check" ? "#3DDC84" : "#FF4D5E"} stroke={ink} strokeWidth={sw} />
          {kind === "check" ? <path d={`M${-s * 0.22} 0 L${-s * 0.05} ${s * 0.17} L${s * 0.24} ${-s * 0.16}`} fill="none" stroke="#fff" strokeWidth={s * 0.1} strokeLinecap="round" strokeLinejoin="round" /> : <path d={`M${-s * 0.18} ${-s * 0.18} L${s * 0.18} ${s * 0.18} M${s * 0.18} ${-s * 0.18} L${-s * 0.18} ${s * 0.18}`} stroke="#fff" strokeWidth={s * 0.1} strokeLinecap="round" />}
        </g>
      );
    case "arrow-up":
    case "arrow-down":
      return <path transform={kind === "arrow-down" ? "rotate(180)" : undefined} d={`M0 ${-s * 0.5} L${s * 0.35} ${-s * 0.1} H${s * 0.14} V${s * 0.5} H${-s * 0.14} V${-s * 0.1} H${-s * 0.35} Z`} fill={kind === "arrow-up" ? "#3DDC84" : "#FF4D5E"} stroke={ink} strokeWidth={sw} />;
    case "money":
      return (
        <g>
          <rect x={-s * 0.45} y={-s * 0.25} width={s * 0.9} height={s * 0.5} rx={10} fill="#7FC97F" stroke={ink} strokeWidth={sw} />
          <circle r={s * 0.14} fill="none" stroke={ink} strokeWidth={sw} />
          <text y={s * 0.07} textAnchor="middle" fontSize={s * 0.2} fontWeight={900} fill={ink} fontFamily="Inter">₹</text>
        </g>
      );
    case "sweat":
      return <g>{[0, 1, 2].map((i) => <path key={i} transform={`translate(${i * s * 0.25} ${((frame * 1.5 + i * 12) % 30) - 15})`} d={`M0 ${-s * 0.12} Q${s * 0.08} 0 0 ${s * 0.08} Q${-s * 0.08} 0 0 ${-s * 0.12} Z`} fill="#8FD0F5" stroke={ink} strokeWidth={sw * 0.5} />)}</g>;
    case "lightning":
      return <path d={`M${s * 0.1} ${-s * 0.5} L${-s * 0.25} ${s * 0.05} H0 L${-s * 0.1} ${s * 0.5} L${s * 0.25} ${-s * 0.05} H0 Z`} fill={pal.gold} stroke={ink} strokeWidth={sw} opacity={frame % 10 < 7 ? 1 : 0.4} />;
    case "question":
    case "exclaim":
      return (
        <g>
          <circle r={s * 0.5} fill={pal.paper} stroke={ink} strokeWidth={sw} />
          <text y={s * 0.2} textAnchor="middle" fontSize={s * 0.6} fontWeight={900} fill={pal.accent} fontFamily="Inter">{kind === "question" ? "?" : "!"}</text>
        </g>
      );
    case "diya":
      return (
        <g>
          <circle cy={-s * 0.15} r={s * 0.45} fill="#FFB347" opacity={0.25 + 0.1 * Math.sin(frame / 4)} />
          <path d={`M${-s * 0.4} 0 Q0 ${s * 0.35} ${s * 0.4} 0 Z`} fill="#C9783A" stroke={ink} strokeWidth={sw} />
          <path d={`M0 ${-s * 0.42} Q${s * 0.12} ${-s * 0.2} 0 0 Q${-s * 0.12} ${-s * 0.2} 0 ${-s * 0.42}`} fill="#FFD23A" transform={`rotate(${Math.sin(frame / 3) * 6})`} />
        </g>
      );
    case "bell":
      return (
        <g transform={`rotate(${Math.sin(frame / 5) * 14} 0 ${-s * 0.5})`}>
          <path d={`M0 ${-s * 0.5} V${-s * 0.38}`} stroke={ink} strokeWidth={sw} />
          <path d={`M${-s * 0.32} ${s * 0.2} Q${-s * 0.3} ${-s * 0.4} 0 ${-s * 0.38} Q${s * 0.3} ${-s * 0.4} ${s * 0.32} ${s * 0.2} Z`} fill={pal.gold} stroke={ink} strokeWidth={sw} />
          <circle cy={s * 0.28} r={s * 0.08} fill={shade(pal.gold, -0.3)} stroke={ink} strokeWidth={sw * 0.6} />
        </g>
      );
    case "lotus":
      return (
        <g>
          {[-60, -30, 0, 30, 60].map((a) => <path key={a} transform={`rotate(${a} 0 ${s * 0.2})`} d={`M0 ${s * 0.2} Q${-s * 0.16} ${-s * 0.1} 0 ${-s * 0.4} Q${s * 0.16} ${-s * 0.1} 0 ${s * 0.2}`} fill={a === 0 ? "#F7A1C4" : "#F2B8CF"} stroke={ink} strokeWidth={sw * 0.7} />)}
          <ellipse cy={s * 0.24} rx={s * 0.45} ry={s * 0.08} fill="#5FA86A" stroke={ink} strokeWidth={sw * 0.6} />
        </g>
      );
    case "om":
      return (
        <g>
          <circle r={s * 0.48} fill={pal.accent} stroke={ink} strokeWidth={sw} />
          <text y={s * 0.2} textAnchor="middle" fontSize={s * 0.6} fill={pal.gold} fontFamily="'Noto Sans Devanagari', serif" fontWeight={700}>ॐ</text>
        </g>
      );
    case "flag":
      return (
        <g>
          <path d={`M${-s * 0.2} ${s * 0.5} V${-s * 0.5}`} stroke={ink} strokeWidth={sw} />
          <path d={`M${-s * 0.2} ${-s * 0.5} Q${s * 0.1} ${-s * 0.42 + Math.sin(frame / 5) * 6} ${s * 0.4} ${-s * 0.35} L${-s * 0.2} ${-s * 0.15} Z`} fill={pal.accent} stroke={ink} strokeWidth={sw * 0.6} />
        </g>
      );
    case "book":
    case "scroll":
      return kind === "book" ? (
        <g>
          <path d={`M0 ${-s * 0.3} Q${-s * 0.25} ${-s * 0.4} ${-s * 0.48} ${-s * 0.32} V${s * 0.3} Q${-s * 0.25} ${s * 0.22} 0 ${s * 0.32} Q${s * 0.25} ${s * 0.22} ${s * 0.48} ${s * 0.3} V${-s * 0.32} Q${s * 0.25} ${-s * 0.4} 0 ${-s * 0.3} Z`} fill={pal.paper} stroke={ink} strokeWidth={sw} />
          <path d={`M0 ${-s * 0.3} V${s * 0.32}`} stroke={ink} strokeWidth={sw * 0.7} />
          {[0, 1, 2].map((i) => <path key={i} d={`M${-s * 0.38} ${-s * 0.15 + i * s * 0.13} H${-s * 0.1} M${s * 0.1} ${-s * 0.15 + i * s * 0.13} H${s * 0.38}`} stroke={shade(pal.ink, 0.5)} strokeWidth={sw * 0.4} />)}
        </g>
      ) : (
        <g>
          <rect x={-s * 0.35} y={-s * 0.4} width={s * 0.7} height={s * 0.8} fill="#F2E2B8" stroke={ink} strokeWidth={sw} />
          <rect x={-s * 0.42} y={-s * 0.48} width={s * 0.84} height={s * 0.12} rx={s * 0.06} fill="#B8864A" stroke={ink} strokeWidth={sw * 0.7} />
          <rect x={-s * 0.42} y={s * 0.36} width={s * 0.84} height={s * 0.12} rx={s * 0.06} fill="#B8864A" stroke={ink} strokeWidth={sw * 0.7} />
          {[0, 1, 2, 3].map((i) => <path key={i} d={`M${-s * 0.24} ${-s * 0.2 + i * s * 0.14} H${s * 0.24}`} stroke="#8A6A3A" strokeWidth={sw * 0.4} />)}
        </g>
      );
    case "globe":
      return (
        <g transform={`rotate(${Math.sin(frame / 20) * 5})`}>
          <circle r={s * 0.45} fill="#4FA3D9" stroke={ink} strokeWidth={sw} />
          <path d={`M${-s * 0.3} ${-s * 0.2} q${s * 0.2} ${-s * 0.15} ${s * 0.3} 0 t${s * 0.1} ${s * 0.25} q${-s * 0.2} ${s * 0.1} ${-s * 0.35} ${-s * 0.05} Z M${s * 0.1} ${s * 0.15} q${s * 0.15} 0 ${s * 0.2} ${s * 0.15} q${-s * 0.1} ${s * 0.1} ${-s * 0.2} 0 Z`} fill="#6BBF59" />
          <ellipse rx={s * 0.45} ry={s * 0.16} fill="none" stroke={ink} strokeWidth={sw * 0.4} opacity={0.5} />
        </g>
      );
    case "pin":
      return <path d={`M0 ${s * 0.5} C${-s * 0.3} ${s * 0.1} ${-s * 0.4} ${-s * 0.1} ${-s * 0.4} ${-s * 0.18} A${s * 0.4} ${s * 0.4} 0 1 1 ${s * 0.4} ${-s * 0.18} C${s * 0.4} ${-s * 0.1} ${s * 0.3} ${s * 0.1} 0 ${s * 0.5} Z`} fill={pal.accent} stroke={ink} strokeWidth={sw} />;
    case "fire":
      return (
        <g>
          <circle r={s * 0.5} fill="#FF9A3A" opacity={0.15} />
          {[-0.2, 0, 0.2].map((k, i) => <path key={i} d={`M${k * s - s * 0.16} ${s * 0.4} Q${k * s} ${-s * (0.45 + 0.1 * Math.sin(frame / 3 + i))} ${k * s + s * 0.16} ${s * 0.4} Z`} fill={i === 1 ? "#FFD23A" : "#FF7A1A"} />)}
        </g>
      );
    case "boat":
      return (
        <g>
          <path d={`M${-s * 0.5} 0 Q${-s * 0.45} ${s * 0.18} 0 ${s * 0.2} Q${s * 0.45} ${s * 0.18} ${s * 0.5} 0 Z`} fill="#8A5A36" stroke={ink} strokeWidth={sw} />
          <path d={`M0 0 V${-s * 0.45} L${s * 0.3} ${-s * 0.05} Z`} fill={pal.paper} stroke={ink} strokeWidth={sw * 0.7} />
        </g>
      );
    case "crown":
      return <path d={`M${-s * 0.4} ${s * 0.25} L${-s * 0.45} ${-s * 0.25} L${-s * 0.2} 0 L0 ${-s * 0.35} L${s * 0.2} 0 L${s * 0.45} ${-s * 0.25} L${s * 0.4} ${s * 0.25} Z`} fill={pal.gold} stroke={ink} strokeWidth={sw} />;
    case "sword":
      return (
        <g transform="rotate(-30)">
          <path d={`M0 ${-s * 0.5} L${s * 0.06} ${s * 0.2} H${-s * 0.06} Z`} fill="#D9DDE3" stroke={ink} strokeWidth={sw * 0.7} />
          <rect x={-s * 0.18} y={s * 0.2} width={s * 0.36} height={s * 0.06} fill={pal.gold} stroke={ink} strokeWidth={sw * 0.6} />
          <rect x={-s * 0.04} y={s * 0.26} width={s * 0.08} height={s * 0.2} fill="#5A3A24" />
        </g>
      );
    case "camera":
      return (
        <g>
          <rect x={-s * 0.45} y={-s * 0.25} width={s * 0.9} height={s * 0.55} rx={s * 0.08} fill="#2C2C34" stroke={ink} strokeWidth={sw} />
          <circle cy={s * 0.03} r={s * 0.18} fill="#5FA8D3" stroke="#fff" strokeWidth={sw * 0.6} />
          <rect x={-s * 0.15} y={-s * 0.35} width={s * 0.3} height={s * 0.1} fill="#2C2C34" />
        </g>
      );
    case "rocket":
      return (
        <g transform={`translate(0 ${Math.sin(frame / 4) * 4}) rotate(30)`}>
          <path d={`M0 ${-s * 0.5} Q${s * 0.2} ${-s * 0.2} ${s * 0.15} ${s * 0.25} H${-s * 0.15} Q${-s * 0.2} ${-s * 0.2} 0 ${-s * 0.5} Z`} fill="#EDEDF2" stroke={ink} strokeWidth={sw} />
          <circle cy={-s * 0.15} r={s * 0.07} fill="#5FA8D3" stroke={ink} strokeWidth={sw * 0.5} />
          <path d={`M${-s * 0.1} ${s * 0.25} Q0 ${s * (0.5 + 0.08 * Math.sin(frame))} ${s * 0.1} ${s * 0.25} Z`} fill="#FF7A1A" />
        </g>
      );
    case "atom":
      return (
        <g>
          {[0, 60, 120].map((a) => <ellipse key={a} rx={s * 0.48} ry={s * 0.16} fill="none" stroke={pal.accent2} strokeWidth={sw * 0.8} transform={`rotate(${a + frame})`} />)}
          <circle r={s * 0.1} fill={pal.accent} />
        </g>
      );
    case "dna":
      return (
        <g>
          {Array.from({ length: 9 }, (_, i) => {
            const y = -s * 0.45 + i * s * 0.11;
            const x = Math.sin(i * 0.8 + frame / 8) * s * 0.25;
            return <g key={i}><path d={`M${-x} ${y} H${x}`} stroke={shade(pal.ink, 0.5)} strokeWidth={sw * 0.5} /><circle cx={x} cy={y} r={s * 0.05} fill={pal.accent} /><circle cx={-x} cy={y} r={s * 0.05} fill={pal.accent2} /></g>;
          })}
        </g>
      );
    case "brain-icon":
      return (
        <g>
          <path d={`M0 ${-s * 0.38} C${s * 0.45} ${-s * 0.45} ${s * 0.55} ${s * 0.1} ${s * 0.3} ${s * 0.3} C${s * 0.15} ${s * 0.42} ${-s * 0.15} ${s * 0.42} ${-s * 0.3} ${s * 0.3} C${-s * 0.55} ${s * 0.1} ${-s * 0.45} ${-s * 0.45} 0 ${-s * 0.38} Z`} fill="#F4A7B9" stroke={ink} strokeWidth={sw} />
          <path d={`M0 ${-s * 0.36} V${s * 0.36} M${-s * 0.25} ${-s * 0.1} q${s * 0.1} ${s * 0.08} 0 ${s * 0.18} M${s * 0.25} ${-s * 0.1} q${-s * 0.1} ${s * 0.08} 0 ${s * 0.18}`} fill="none" stroke={shade("#F4A7B9", -0.35)} strokeWidth={sw * 0.6} />
        </g>
      );
    case "table":
      return (
        <g>
          <rect x={-s * 1.4} y={-s * 0.08} width={s * 2.8} height={s * 0.16} rx={10} fill={shade(pal.accent, -0.25)} stroke={ink} strokeWidth={sw} />
          <rect x={-s * 1.35} y={s * 0.08} width={s * 2.7} height={s * 0.5} fill={shade(pal.accent, -0.4)} stroke={ink} strokeWidth={sw} />
          {label && <text y={s * 0.4} textAnchor="middle" fontSize={s * 0.18} fill={pal.paper}>{label}</text>}
        </g>
      );
  }
};

/** Thought bubble holding a prop (worry, idea, craving). */
export const Thought: React.FC<{ style: ToonStyle; size: number; children: React.ReactNode }> = ({ style, size, children }) => (
  <g>
    <ellipse rx={size * 0.62} ry={size * 0.5} fill={style.palette.paper} stroke={style.outline} strokeWidth={style.outlineWidth * 0.8} />
    <circle cx={-size * 0.45} cy={size * 0.55} r={size * 0.08} fill={style.palette.paper} stroke={style.outline} strokeWidth={style.outlineWidth * 0.6} />
    <circle cx={-size * 0.58} cy={size * 0.72} r={size * 0.05} fill={style.palette.paper} stroke={style.outline} strokeWidth={style.outlineWidth * 0.6} />
    {children}
  </g>
);
