import { seeded } from "../lib/random";
import { shade } from "./color";
import type { ToonStyle } from "./styles";

/** Real-world places, drawn so a topic about a place actually shows it. */
export const PLACES = ["ghats", "cremation-ghat", "aarti", "river", "mountains", "desert-fort", "beach", "forest", "village", "bazaar", "city", "cosmos", "battlefield"] as const;
export type PlaceId = (typeof PLACES)[number];

type P = { place: PlaceId; time: "day" | "night" | "sunset"; style: ToonStyle; W: number; H: number; frame: number };

/** Curvilinear Nagara temple spire (shikhara) with a flag. */
const Shikhara: React.FC<{ x: number; y: number; w: number; h: number; fill: string; ink: string; sw: number; gold: string; flag: string; frame: number }> = ({ x, y, w, h, fill, ink, sw, gold, flag, frame }) => (
  <g>
    <path d={`M${x - w / 2} ${y} Q${x - w * 0.55} ${y - h * 0.6} ${x} ${y - h} Q${x + w * 0.55} ${y - h * 0.6} ${x + w / 2} ${y} Z`} fill={fill} stroke={ink} strokeWidth={sw} />
    {[0.25, 0.5, 0.75].map((k) => (
      <path key={k} d={`M${x - (w / 2) * (1 - k * 0.6)} ${y - h * k} H${x + (w / 2) * (1 - k * 0.6)}`} stroke={ink} strokeWidth={sw * 0.5} opacity={0.6} />
    ))}
    <ellipse cx={x} cy={y - h} rx={w * 0.12} ry={w * 0.06} fill={gold} stroke={ink} strokeWidth={sw * 0.5} />
    <path d={`M${x} ${y - h} V${y - h - w * 0.5}`} stroke={ink} strokeWidth={sw * 0.6} />
    <path d={`M${x} ${y - h - w * 0.5} q${w * 0.18} ${w * 0.06 + Math.sin(frame / 6) * 4} ${w * 0.32} ${w * 0.04} l${-w * 0.3} ${w * 0.16} Z`} fill={flag} />
  </g>
);

const Boat: React.FC<{ x: number; y: number; s: number; ink: string; sw: number; wood: string; lamp?: boolean }> = ({ x, y, s, ink, sw, wood, lamp }) => (
  <g transform={`translate(${x} ${y})`}>
    <path d={`M${-s} 0 Q${-s * 0.9} ${s * 0.28} 0 ${s * 0.3} Q${s * 0.9} ${s * 0.28} ${s} 0 Z`} fill={wood} stroke={ink} strokeWidth={sw} />
    <path d={`M${-s * 0.4} 0 V${-s * 0.35} H${s * 0.4} V0`} fill={shade(wood, 0.3)} stroke={ink} strokeWidth={sw * 0.7} />
    {lamp && <circle cx={s * 0.7} cy={-s * 0.1} r={s * 0.08} fill="#FFD27A" />}
  </g>
);

const Smoke: React.FC<{ x: number; y: number; s: number; frame: number }> = ({ x, y, s, frame }) => (
  <g>
    {Array.from({ length: 7 }, (_, i) => {
      const k = ((frame * 0.6 + i * 18) % 120) / 120;
      return <circle key={i} cx={x + Math.sin(k * 6 + i) * s * 0.4} cy={y - k * s * 4} r={s * (0.3 + k * 0.7)} fill="#B8B0A8" opacity={0.35 * (1 - k)} />;
    })}
  </g>
);

const Fire: React.FC<{ x: number; y: number; s: number; frame: number; ink: string; sw: number }> = ({ x, y, s, frame, ink, sw }) => (
  <g>
    <rect x={x - s * 0.7} y={y - s * 0.18} width={s * 1.4} height={s * 0.18} fill="#6B4630" stroke={ink} strokeWidth={sw * 0.6} />
    <rect x={x - s * 0.6} y={y - s * 0.34} width={s * 1.2} height={s * 0.16} fill="#7A5236" stroke={ink} strokeWidth={sw * 0.6} />
    {[-0.35, 0, 0.35].map((k, i) => (
      <path key={i} d={`M${x + k * s - s * 0.2} ${y - s * 0.34} Q${x + k * s} ${y - s * (1 + 0.25 * Math.sin(frame / 3 + i))} ${x + k * s + s * 0.2} ${y - s * 0.34} Z`} fill={i === 1 ? "#FFD23A" : "#FF7A1A"} opacity={0.95} />
    ))}
    <circle cx={x} cy={y - s * 0.5} r={s * 1.4} fill="#FF9A3A" opacity={0.12 + 0.05 * Math.sin(frame / 4)} />
  </g>
);

export const PlaceBackdrop: React.FC<P> = ({ place, time, style, W, H, frame }) => {
  const pal = style.palette;
  const ink = style.outline;
  const sw = Math.max(2, style.outlineWidth * 0.55);
  const gy = H * 0.78;
  const night = time === "night" || place === "aarti" || place === "cosmos";
  const dusk = time === "sunset";
  const sky0 = night ? "#0B1026" : dusk ? "#F5A86B" : "#9FD3F0";
  const sky1 = night ? "#2A2457" : dusk ? "#7A4E8C" : "#FCE9C8";
  const water = night ? "#1B2D55" : dusk ? "#C77A62" : "#5FA8C8";
  const stars = night ? Array.from({ length: 50 }, (_, i) => <circle key={i} cx={seeded(i) * W} cy={seeded(i + 50) * H * 0.45} r={1.5 + seeded(i + 99) * 3} fill="#FFF6D8" opacity={0.4 + 0.6 * Math.abs(Math.sin(frame / 18 + i))} />) : null;
  const sun = !night ? <circle cx={W * 0.72} cy={H * (dusk ? 0.34 : 0.16)} r={W * 0.08} fill={dusk ? "#FFC27A" : "#FFE69A"} /> : <circle cx={W * 0.74} cy={H * 0.14} r={W * 0.05} fill="#F7EFC8" />;
  const sky = (
    <>
      <defs>
        <linearGradient id="placeSky" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={sky0} />
          <stop offset="1" stopColor={sky1} />
        </linearGradient>
      </defs>
      <rect width={W} height={H} fill="url(#placeSky)" />
      {stars}
      {sun}
    </>
  );
  // waterline for river places
  const riverY = H * 0.5;
  const ripples = (y0: number, y1: number) =>
    Array.from({ length: 14 }, (_, i) => {
      const y = y0 + seeded(i) * (y1 - y0);
      const x = ((seeded(i + 7) * W + frame * (1 + seeded(i + 3))) % (W * 1.2)) - W * 0.1;
      return <path key={i} d={`M${x} ${y} q${W * 0.03} -6 ${W * 0.06} 0`} stroke="#fff" strokeWidth={3} fill="none" opacity={0.35} />;
    });

  switch (place) {
    case "ghats":
    case "cremation-ghat":
    case "aarti": {
      // Varanasi grammar: stacked riverside buildings + temple spires, a steep stepped bank,
      // the river with boats, and a stone ghat platform in the foreground where the cast stands.
      const bankTop = H * 0.44;
      const bankBot = H * 0.55;
      const fg = H * 0.72;
      const bw = Math.min(W * 0.16, H * 0.095);
      const n = Math.ceil(W / (bw * 0.82)) + 1;
      const stone = night ? "#6A5A52" : "#D8B98A";
      const cols = ["#E8B86B", "#D98A6A", "#F0D9A8", "#C96F4A", pal.wall, "#E9C79A", "#B8604A"];
      return (
        <g>
          {sky}
          {/* the city climbing the bank */}
          {Array.from({ length: n }, (_, i) => {
            const bh = H * (0.08 + seeded(i + 21) * 0.13);
            const x = i * bw * 0.82 - bw * 0.3;
            const col = cols[i % cols.length]!;
            const c = night ? shade(col, -0.55) : col;
            const top = bankTop - bh;
            const kind = i % 4;
            return (
              <g key={i}>
                <rect x={x} y={top} width={bw} height={bh} fill={c} stroke={ink} strokeWidth={sw} />
                {Array.from({ length: Math.floor(bh / 60) * 2 }, (_, j) => (
                  <path key={j} d={`M${x + bw * 0.14 + (j % 2) * bw * 0.44} ${top + 52 + Math.floor(j / 2) * 58} V${top + 34 + Math.floor(j / 2) * 58} a${bw * 0.14} ${bw * 0.14} 0 0 1 ${bw * 0.28} 0 V${top + 52 + Math.floor(j / 2) * 58} Z`} fill={night && seeded(i * 9 + j) > 0.35 ? "#FFD27A" : shade(col, -0.35)} />
                ))}
                {kind === 1 && <Shikhara x={x + bw / 2} y={top} w={bw * 0.78} h={H * 0.11} fill={night ? "#8A5A3A" : "#F2C14E"} ink={ink} sw={sw} gold={pal.gold} flag="#E2483A" frame={frame} />}
                {kind === 3 && <path d={`M${x + bw * 0.12} ${top} Q${x + bw / 2} ${top - bw * 0.55} ${x + bw * 0.88} ${top} Z`} fill={night ? "#5A4A3A" : "#EADBB8"} stroke={ink} strokeWidth={sw} />}
                {kind === 2 && [0.25, 0.75].map((k) => <path key={k} d={`M${x + bw * (k - 0.14)} ${top} V${top - bw * 0.16} Q${x + bw * k} ${top - bw * 0.36} ${x + bw * (k + 0.14)} ${top - bw * 0.16} V${top}`} fill={c} stroke={ink} strokeWidth={sw * 0.7} />)}
              </g>
            );
          })}
          {/* steep steps down to the water */}
          {Array.from({ length: 7 }, (_, i) => {
            const y = bankTop + ((bankBot - bankTop) / 7) * i;
            return <rect key={i} y={y} width={W} height={(bankBot - bankTop) / 7} fill={shade(stone, -0.04 * (i % 2) - i * 0.03)} stroke={shade(stone, -0.3)} strokeWidth={sw * 0.5} />;
          })}
          {/* tiny umbrellas + pilgrims on the far steps */}
          {Array.from({ length: Math.ceil(W / 160) }, (_, i) => {
            const x = i * 160 + 50 + seeded(i + 60) * 40;
            const y = bankTop + (bankBot - bankTop) * (0.3 + seeded(i + 61) * 0.5);
            return (
              <g key={i}>
                {i % 2 === 0 && <path d={`M${x - 34} ${y - 30} Q${x} ${y - 54} ${x + 34} ${y - 30} Z`} fill={["#E9A23B", "#C93A2E", "#E8D6A6"][i % 3]} stroke={ink} strokeWidth={sw * 0.5} />}
                {i % 2 === 0 && <path d={`M${x} ${y - 30} V${y}`} stroke={ink} strokeWidth={3} />}
                {i % 2 === 1 && <g fill={night ? "#2A2030" : "#4A3A44"}><circle cx={x} cy={y - 26} r={7} /><rect x={x - 7} y={y - 19} width={14} height={19} rx={5} /></g>}
              </g>
            );
          })}
          {place === "cremation-ghat" && [0.2, 0.55, 0.82].map((k, i) => (
            <g key={i}>
              <Fire x={W * k} y={bankBot - 6} s={W * 0.035} frame={frame + i * 7} ink={ink} sw={sw * 0.6} />
              <Smoke x={W * k} y={bankBot - 30} s={W * 0.04} frame={frame + i * 20} />
            </g>
          ))}
          {/* the river */}
          <rect y={bankBot} width={W} height={fg - bankBot + 4} fill={water} />
          <rect y={bankBot} width={W} height={10} fill={shade(water, -0.25)} opacity={0.6} />
          {ripples(bankBot + 20, fg - 10)}
          <Boat x={((frame * 1.6) % (W * 1.4)) - W * 0.2} y={bankBot + (fg - bankBot) * 0.35} s={Math.min(W, H * 0.6) * 0.1} ink={ink} sw={sw} wood="#8A5A36" lamp={night} />
          <Boat x={W - ((frame * 1.0 + W * 0.6) % (W * 1.4)) + W * 0.2} y={bankBot + (fg - bankBot) * 0.75} s={Math.min(W, H * 0.6) * 0.13} ink={ink} sw={sw} wood="#A0522D" lamp={night} />
          {night && Array.from({ length: 16 }, (_, i) => {
            const x = ((seeded(i + 300) * W * 1.2 + frame * (0.6 + seeded(i) * 0.6)) % (W * 1.2)) - W * 0.1;
            const y = bankBot + 30 + seeded(i + 310) * (fg - bankBot - 60);
            return (
              <g key={i}>
                <circle cx={x} cy={y} r={22} fill="#FFB347" opacity={0.25} />
                <path d={`M${x - 12} ${y} h24 l-5 8 h-14 Z`} fill="#C9783A" />
                <path d={`M${x} ${y - 14} q6 8 0 14 q-6 -6 0 -14`} fill="#FFD23A" />
              </g>
            );
          })}
          {/* foreground ghat platform */}
          <rect y={fg} width={W} height={H - fg} fill={stone} stroke={ink} strokeWidth={sw} />
          <rect y={fg} width={W} height={H * 0.018} fill={shade(stone, 0.15)} stroke={ink} strokeWidth={sw * 0.6} />
          {Array.from({ length: 5 }, (_, i) => (
            <path key={i} d={`M0 ${fg + H * 0.04 + i * H * 0.05} H${W}`} stroke={shade(stone, -0.18)} strokeWidth={sw} />
          ))}
          {[0.08, 0.92].map((x, i) => (
            <g key={i}>
              <path d={`M${W * x} ${fg + H * 0.06} V${fg - H * 0.1}`} stroke="#5A3A24" strokeWidth={10} />
              <path d={`M${W * x - H * 0.06} ${fg - H * 0.1} Q${W * x} ${fg - H * 0.16} ${W * x + H * 0.06} ${fg - H * 0.1} Z`} fill={i ? "#C93A2E" : "#E9A23B"} stroke={ink} strokeWidth={sw} />
              {Array.from({ length: 6 }, (_, k) => <path key={k} d={`M${W * x} ${fg - H * 0.145} L${W * x - H * 0.06 + k * H * 0.024} ${fg - H * 0.1}`} stroke={shade(i ? "#C93A2E" : "#E9A23B", -0.3)} strokeWidth={2} />)}
            </g>
          ))}
          {place === "cremation-ghat" && (
            <>
              <Fire x={W * 0.3} y={fg + H * 0.02} s={Math.min(W, H * 0.6) * 0.1} frame={frame} ink={ink} sw={sw} />
              <Smoke x={W * 0.3} y={fg - H * 0.05} s={Math.min(W, H * 0.6) * 0.08} frame={frame} />
              {Array.from({ length: 6 }, (_, i) => <rect key={i} x={W * 0.6 + (i % 3) * 30} y={fg + H * 0.01 - Math.floor(i / 3) * 18} width={W * 0.12} height={16} rx={7} fill="#7A5236" stroke={ink} strokeWidth={sw * 0.5} />)}
            </>
          )}
          {place === "aarti" &&
            [0.3, 0.5, 0.7].map((x, i) => (
              <g key={i}>
                <rect x={W * x - 40} y={fg - 8} width={80} height={40} fill="#7A3A24" stroke={ink} strokeWidth={sw} />
                <g transform={`rotate(${Math.sin(frame / 9 + i) * 28} ${W * x} ${fg - H * 0.13})`}>
                  <path d={`M${W * x} ${fg - H * 0.13} V${fg - H * 0.2}`} stroke={pal.gold} strokeWidth={8} />
                  {[-1, 0, 1].map((k) => (
                    <g key={k}>
                      <circle cx={W * x + k * 28} cy={fg - H * 0.21 - (k === 0 ? 22 : 0)} r={50} fill="#FFB347" opacity={0.22} />
                      <path d={`M${W * x + k * 28} ${fg - H * 0.21 - (k === 0 ? 22 : 0) - 26} q10 14 0 26 q-10 -12 0 -26`} fill="#FFD23A" />
                    </g>
                  ))}
                </g>
              </g>
            ))}
        </g>
      );
    }
    case "river":
      return (
        <g>
          {sky}
          <path d={`M0 ${H * 0.45} Q${W * 0.3} ${H * 0.38} ${W * 0.6} ${H * 0.44} T${W} ${H * 0.42} V${H * 0.52} H0 Z`} fill={pal.accent2} stroke={ink} strokeWidth={sw} />
          <rect y={H * 0.5} width={W} height={H * 0.5} fill={water} />
          {ripples(H * 0.52, H)}
          <Boat x={W * 0.5 + Math.sin(frame / 30) * W * 0.1} y={H * 0.62} s={W * 0.1} ink={ink} sw={sw} wood="#8A5A36" />
          <rect y={gy} width={W} height={H - gy} fill="#D9BF94" stroke={ink} strokeWidth={sw} />
        </g>
      );
    case "mountains":
      return (
        <g>
          {sky}
          {[0, 1, 2].map((layer) => (
            <path key={layer} d={`M0 ${gy - H * (0.18 - layer * 0.05)} ${Array.from({ length: 6 }, (_, i) => `L${(i + 0.5) * (W / 5)} ${gy - H * (0.42 - layer * 0.1) + seeded(i + layer * 9) * H * 0.12} L${(i + 1) * (W / 5)} ${gy - H * (0.2 - layer * 0.05)}`).join(" ")} V${H} H0 Z`} fill={shade(pal.accent2, -0.35 + layer * 0.15)} stroke={ink} strokeWidth={sw} />
          ))}
          {[0.5, 2.5, 4.5].map((k, i) => <path key={i} d={`M${(k + 0.5) * (W / 5) - 40} ${gy - H * 0.36} l40 -40 l40 40 Z`} fill="#fff" opacity={0.85} />)}
          <rect y={gy} width={W} height={H - gy} fill={pal.ground} />
        </g>
      );
    case "desert-fort": {
      // Rajasthan hill fort: golden sandstone on a ridge, round bastions, layered walls, havelis and camels below
      const sand = night ? "#7A5A3A" : "#E8B86B";
      const stoneF = night ? "#8A6A3A" : "#D9A04A";
      const hillY = H * 0.5;
      const fx0 = W * 0.06;
      const fw = W * 0.88;
      const nB = Math.max(5, Math.round(fw / Math.min(W * 0.17, H * 0.1)));
      return (
        <g>
          {sky}
          <path d={`M0 ${H * 0.6} Q${W * 0.3} ${H * 0.55} ${W * 0.6} ${H * 0.6} T${W} ${H * 0.58} V${H} H0 Z`} fill={shade(sand, -0.08)} />
          {/* Trikuta-style ridge */}
          <path d={`M${-W * 0.05} ${H * 0.64} Q${W * 0.2} ${hillY + H * 0.02} ${W * 0.5} ${hillY} Q${W * 0.8} ${hillY + H * 0.02} ${W * 1.05} ${H * 0.64} Z`} fill={shade(stoneF, -0.25)} stroke={ink} strokeWidth={sw} />
          {/* outer wall with round bastions */}
          <rect x={fx0} y={hillY - H * 0.1} width={fw} height={H * 0.1} fill={stoneF} stroke={ink} strokeWidth={sw} />
          {Array.from({ length: Math.round(fw / 40) }, (_, i) => <rect key={i} x={fx0 + i * 40 + 6} y={hillY - H * 0.1 - 16} width={24} height={16} fill={stoneF} stroke={ink} strokeWidth={sw * 0.5} />)}
          {Array.from({ length: nB }, (_, i) => {
            const x = fx0 + (fw / (nB - 1)) * i;
            const bw = Math.min(W * 0.11, H * 0.065);
            const top = hillY - H * 0.15;
            return (
              <g key={i}>
                <path d={`M${x - bw / 2} ${hillY} V${top + bw * 0.4} Q${x} ${top - bw * 0.1} ${x + bw / 2} ${top + bw * 0.4} V${hillY} Z`} fill={shade(stoneF, 0.06)} stroke={ink} strokeWidth={sw} />
                {[-0.25, 0, 0.25].map((k) => <rect key={k} x={x + k * bw - 6} y={top + bw * 0.15} width={12} height={14} fill={shade(stoneF, -0.35)} />)}
                <path d={`M${x - bw * 0.3} ${top + bw * 0.62} h${bw * 0.6}`} stroke={shade(stoneF, -0.3)} strokeWidth={sw * 0.5} />
              </g>
            );
          })}
          {/* palace inside the walls: tiers with jharokha balconies and chhatris */}
          {[0.25, 0.5, 0.72].map((k, i) => {
            const pw = W * 0.2;
            const ph = H * (0.1 + (i === 1 ? 0.05 : 0));
            const x = W * k - pw / 2;
            const y = hillY - H * 0.1 - ph;
            return (
              <g key={i}>
                <rect x={x} y={y} width={pw} height={ph} fill={shade(stoneF, 0.12)} stroke={ink} strokeWidth={sw} />
                {Array.from({ length: 3 }, (_, j) => (
                  <g key={j}>
                    <path d={`M${x + pw * (0.12 + j * 0.3)} ${y + ph * 0.75} V${y + ph * 0.42} q${pw * 0.08} ${-ph * 0.18} ${pw * 0.16} 0 V${y + ph * 0.75} Z`} fill={night ? "#FFD27A" : shade(stoneF, -0.4)} />
                    <rect x={x + pw * (0.1 + j * 0.3)} y={y + ph * 0.75} width={pw * 0.2} height={8} fill={shade(stoneF, -0.2)} />
                  </g>
                ))}
                {[0.2, 0.8].map((c) => (
                  <g key={c}>
                    <rect x={x + pw * c - 4} y={y - 22} width={8} height={22} fill={shade(stoneF, -0.1)} />
                    <path d={`M${x + pw * c - 22} ${y - 20} Q${x + pw * c} ${y - 52} ${x + pw * c + 22} ${y - 20} Z`} fill={shade(stoneF, 0.1)} stroke={ink} strokeWidth={sw * 0.6} />
                  </g>
                ))}
                {i === 1 && <path d={`M${x + pw / 2} ${y - 50} V${y - 100} l40 12 l-40 12`} stroke={ink} strokeWidth={4} fill="#E2483A" />}
              </g>
            );
          })}
          {/* gate */}
          <path d={`M${W * 0.46} ${hillY} V${hillY - H * 0.06} Q${W * 0.5} ${hillY - H * 0.09} ${W * 0.54} ${hillY - H * 0.06} V${hillY} Z`} fill="#4A2E1C" stroke={ink} strokeWidth={sw} />
          {/* havelis below the fort */}
          {Array.from({ length: Math.ceil(W / (W * 0.15)) + 1 }, (_, i) => {
            const hw = W * 0.15;
            const hh = H * (0.05 + seeded(i + 70) * 0.04);
            const x = i * hw * 0.95 - hw * 0.2;
            const y = H * 0.64 - hh;
            return (
              <g key={i}>
                <rect x={x} y={y} width={hw} height={hh + H * 0.02} fill={shade(sand, 0.05 - seeded(i) * 0.1)} stroke={ink} strokeWidth={sw * 0.7} />
                {[0.2, 0.55].map((k) => <path key={k} d={`M${x + hw * k} ${y + hh * 0.7} V${y + hh * 0.35} q${hw * 0.1} ${-hh * 0.2} ${hw * 0.2} 0 V${y + hh * 0.7} Z`} fill={night ? "#FFD27A" : shade(sand, -0.35)} />)}
              </g>
            );
          })}
          <rect y={H * 0.66} width={W} height={H} fill={sand} />
          {/* dunes + camels */}
          <path d={`M0 ${gy - H * 0.02} Q${W * 0.25} ${gy - H * 0.06} ${W * 0.5} ${gy - H * 0.02} T${W} ${gy - H * 0.03} V${H} H0 Z`} fill={shade(sand, 0.06)} />
          {[0.18, 0.82].map((k, i) => {
            const x = ((W * k + frame * (i ? -0.8 : 0.6)) % (W * 1.2) + W * 1.2) % (W * 1.2) - W * 0.1;
            const c = night ? "#3A2A20" : "#8A5A30";
            return (
              <g key={i} transform={`translate(${x} ${gy - H * 0.05}) scale(${i ? -1 : 1} 1)`}>
                <ellipse cx={0} cy={-60} rx={70} ry={34} fill={c} />
                <ellipse cx={-14} cy={-88} rx={26} ry={20} fill={c} />
                <path d={`M50 -70 Q90 -100 96 -130 L112 -128 Q110 -96 70 -54 Z`} fill={c} />
                {[-46, -20, 24, 48].map((lx, j) => <rect key={lx} x={lx} y={-36} width={10} height={60} fill={c} transform={`rotate(${Math.sin(frame / 6 + j) * 6} ${lx + 5} -36)`} />)}
              </g>
            );
          })}
        </g>
      );
    }
    case "beach":
      return (
        <g>
          {sky}
          <rect y={H * 0.48} width={W} height={H * 0.2} fill={water} />
          {ripples(H * 0.5, H * 0.66)}
          <path d={`M0 ${H * 0.66} Q${W * 0.5} ${H * 0.62} ${W} ${H * 0.66} V${H} H0 Z`} fill="#F2D9A0" />
          <path d={`M${W * 0.82} ${gy} Q${W * 0.8} ${H * 0.5} ${W * 0.86} ${H * 0.36}`} stroke="#7A5236" strokeWidth={22} fill="none" />
          {[0, 1, 2, 3].map((i) => <path key={i} d={`M${W * 0.86} ${H * 0.36} q${Math.cos(i * 1.6) * W * 0.12} ${Math.sin(i * 1.6) * H * 0.03 + 30} ${Math.cos(i * 1.6) * W * 0.2} ${60}`} stroke={pal.accent2} strokeWidth={26} fill="none" strokeLinecap="round" />)}
        </g>
      );
    case "forest":
      return (
        <g>
          {sky}
          {Array.from({ length: 12 }, (_, i) => {
            const x = seeded(i) * W;
            const h = H * (0.25 + seeded(i + 4) * 0.2);
            return (
              <g key={i}>
                <rect x={x - 10} y={gy - h * 0.4} width={20} height={h * 0.4} fill="#5A3A24" />
                <path d={`M${x - h * 0.22} ${gy - h * 0.35} L${x} ${gy - h} L${x + h * 0.22} ${gy - h * 0.35} Z`} fill={shade(pal.accent2, -0.1 - seeded(i + 8) * 0.3)} stroke={ink} strokeWidth={sw} />
              </g>
            );
          })}
          <rect y={gy} width={W} height={H - gy} fill={shade(pal.accent2, -0.2)} />
        </g>
      );
    case "village":
      return (
        <g>
          {sky}
          <rect y={H * 0.55} width={W} height={H * 0.45} fill="#C9A86A" />
          {[0.12, 0.42, 0.72].map((x, i) => (
            <g key={i}>
              <rect x={W * x} y={gy - H * 0.16} width={W * 0.2} height={H * 0.16} fill="#D9A27A" stroke={ink} strokeWidth={sw} />
              <path d={`M${W * x - W * 0.02} ${gy - H * 0.16} L${W * (x + 0.1)} ${gy - H * 0.27} L${W * (x + 0.22)} ${gy - H * 0.16} Z`} fill="#A0522D" stroke={ink} strokeWidth={sw} />
              <rect x={W * (x + 0.07)} y={gy - H * 0.08} width={W * 0.06} height={H * 0.08} fill="#5A3A24" />
            </g>
          ))}
          <circle cx={W * 0.9} cy={gy - H * 0.2} r={W * 0.1} fill={pal.accent2} stroke={ink} strokeWidth={sw} />
          <rect y={gy} width={W} height={H - gy} fill="#B58A54" />
        </g>
      );
    case "bazaar":
      return (
        <g>
          {sky}
          {Array.from({ length: 5 }, (_, i) => {
            const x = i * W * 0.21 - W * 0.02;
            const col = ["#E2483A", "#F2A33A", "#2AA3A3", "#7B5CD6", "#E94B6A"][i]!;
            return (
              <g key={i}>
                <rect x={x} y={gy - H * 0.24} width={W * 0.2} height={H * 0.24} fill={shade(pal.wall, -0.1)} stroke={ink} strokeWidth={sw} />
                <path d={`M${x - 10} ${gy - H * 0.16} H${x + W * 0.2 + 10} L${x + W * 0.2} ${gy - H * 0.11} H${x} Z`} fill={col} stroke={ink} strokeWidth={sw} />
                {Array.from({ length: 3 }, (_, j) => <circle key={j} cx={x + 30 + j * 50} cy={gy - H * 0.06} r={18} fill={["#E34B3A", "#F2A33A", "#4F9A3C"][j]} stroke={ink} strokeWidth={sw * 0.6} />)}
              </g>
            );
          })}
          <rect y={gy} width={W} height={H - gy} fill="#9C7A56" />
        </g>
      );
    case "city":
      return (
        <g>
          {sky}
          {Array.from({ length: 10 }, (_, i) => {
            const bw = W * 0.12;
            const bh = H * (0.2 + seeded(i + 3) * 0.32);
            const x = i * W * 0.1 - W * 0.02;
            return (
              <g key={i}>
                <rect x={x} y={gy - bh} width={bw} height={bh} fill={shade(i % 2 ? "#5B6B8C" : "#7A8AA8", night ? -0.5 : 0)} stroke={ink} strokeWidth={sw} />
                {Array.from({ length: 10 }, (_, j) => <rect key={j} x={x + 8 + (j % 2) * bw * 0.48} y={gy - bh + 14 + Math.floor(j / 2) * 40} width={bw * 0.36} height={22} fill={night && seeded(i * 13 + j) > 0.4 ? "#FFD27A" : "#BFD9EE"} opacity={0.9} />)}
              </g>
            );
          })}
          <rect y={gy} width={W} height={H - gy} fill="#3A3F4C" />
        </g>
      );
    case "cosmos":
      return (
        <g>
          <rect width={W} height={H} fill="#05061A" />
          {Array.from({ length: 120 }, (_, i) => <circle key={i} cx={seeded(i) * W} cy={seeded(i + 200) * H} r={1 + seeded(i + 400) * 2.5} fill="#fff" opacity={0.3 + 0.7 * Math.abs(Math.sin(frame / 20 + i))} />)}
          <circle cx={W * 0.5} cy={H * 0.4} r={W * 0.22} fill="url(#nebula)" />
          <defs>
            <radialGradient id="nebula">
              <stop offset="0" stopColor="#B36BFF" stopOpacity={0.7} />
              <stop offset="1" stopColor="#1A0A40" stopOpacity={0} />
            </radialGradient>
          </defs>
          <circle cx={W * 0.25} cy={H * 0.2} r={W * 0.05} fill="#F2C14E" />
        </g>
      );
    case "battlefield":
      return (
        <g>
          {sky}
          <path d={`M0 ${H * 0.6} Q${W * 0.5} ${H * 0.54} ${W} ${H * 0.6} V${H} H0 Z`} fill="#A08A5A" />
          {Array.from({ length: 9 }, (_, i) => (
            <g key={i} transform={`translate(${W * (0.08 + i * 0.105)} ${H * 0.62})`}>
              <path d="M0 0 V-70" stroke={ink} strokeWidth={5} />
              <path d={`M0 -70 l${30 + Math.sin(frame / 5 + i) * 6} 10 l${-30 - Math.sin(frame / 5 + i) * 6} 12 Z`} fill={i % 2 ? pal.accent : pal.gold} />
            </g>
          ))}
          <Smoke x={W * 0.3} y={H * 0.6} s={W * 0.06} frame={frame} />
          <rect y={gy} width={W} height={H - gy} fill="#8A7048" />
        </g>
      );
  }
};

/** Background crowd of simple silhouettes (pilgrims, audience, armies). */
export const Crowd: React.FC<{ W: number; y: number; n: number; color: string; frame: number }> = ({ W, y, n, color, frame }) => (
  <g opacity={0.85}>
    {Array.from({ length: n }, (_, i) => {
      const x = (i + 0.5) * (W / n) + (seeded(i) - 0.5) * 30;
      const s = 0.8 + seeded(i + 5) * 0.4;
      const bob = Math.sin(frame / 10 + i) * 3;
      return (
        <g key={i} transform={`translate(${x} ${y + bob}) scale(${s})`}>
          <circle cx={0} cy={-120} r={22} fill={color} />
          <path d="M-30 -95 Q0 -110 30 -95 L36 0 H-36 Z" fill={color} />
        </g>
      );
    })}
  </g>
);
