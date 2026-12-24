import { useId } from "react";
import { shade } from "./color";
import type { ToonStyle } from "./styles";

/** Who a character is: stays locked for the whole reel (the "character bible"). */
export type Look = {
  skin: string;
  hair: "short" | "bun" | "ponytail" | "bald" | "long" | "crown" | "turban";
  hairColor: string;
  top: string;
  bottom: string;
  pattern?: "none" | "dots" | "stripes" | "border";
  glasses?: boolean;
  moustache?: boolean;
  beard?: boolean;
  bindi?: boolean;
  dupatta?: string;
  coat?: boolean;
  /** relative height: 1 = adult, 0.8 = teen, 0.65 = child */
  scale?: number;
};

export type Expression = "neutral" | "happy" | "sad" | "worried" | "surprised" | "angry" | "sleepy" | "pain" | "determined";

/** Joint angles in degrees. Arms: 0 = hanging, 90 = out sideways, 180 = straight up. Elbow bends the forearm inward. */
export type Pose = {
  lSh: number;
  lEl: number;
  rSh: number;
  rEl: number;
  lLeg: number;
  rLeg: number;
  lean: number;
  headTilt: number;
  /** -1 look left … 1 look right (shifts face features) */
  look: number;
  /** vertical bob in px */
  bob: number;
};

export const POSES = {
  stand: { lSh: 8, lEl: 6, rSh: 8, rEl: 6, lLeg: 4, rLeg: 4, lean: 0, headTilt: 0, look: 0, bob: 0 },
  wave: { lSh: 8, lEl: 6, rSh: 150, rEl: 25, lLeg: 4, rLeg: 4, lean: -2, headTilt: 4, look: 0.2, bob: 0 },
  point: { lSh: 10, lEl: 8, rSh: 96, rEl: -4, lLeg: 5, rLeg: 6, lean: 3, headTilt: -3, look: 0.7, bob: 0 },
  think: { lSh: 30, lEl: 95, rSh: 40, rEl: 145, lLeg: 4, rLeg: 4, lean: 0, headTilt: 8, look: -0.4, bob: 0 },
  worried: { lSh: 150, lEl: 125, rSh: 150, rEl: 125, lLeg: 6, rLeg: 6, lean: 0, headTilt: -4, look: 0, bob: 0 },
  happy: { lSh: 160, lEl: 12, rSh: 160, rEl: 12, lLeg: 10, rLeg: 10, lean: 0, headTilt: 6, look: 0, bob: -14 },
  shrug: { lSh: 50, lEl: -95, rSh: 50, rEl: -95, lLeg: 5, rLeg: 5, lean: 0, headTilt: 7, look: 0, bob: 0 },
  belly: { lSh: 22, lEl: 98, rSh: 22, rEl: 98, lLeg: 4, rLeg: 4, lean: 6, headTilt: 10, look: 0, bob: 6 },
  drink: { lSh: 10, lEl: 8, rSh: 55, rEl: 150, lLeg: 4, rLeg: 4, lean: -4, headTilt: -10, look: 0.1, bob: 0 },
  hold: { lSh: 10, lEl: 8, rSh: 62, rEl: 58, lLeg: 4, rLeg: 4, lean: 2, headTilt: 3, look: 0.4, bob: 0 },
  present: { lSh: 70, lEl: 40, rSh: 70, rEl: 40, lLeg: 6, rLeg: 6, lean: 0, headTilt: 4, look: 0, bob: 0 },
  facepalm: { lSh: 10, lEl: 8, rSh: 50, rEl: 160, lLeg: 4, rLeg: 4, lean: 5, headTilt: 12, look: 0, bob: 4 },
  sleepy: { lSh: 4, lEl: 4, rSh: 4, rEl: 4, lLeg: 2, rLeg: 2, lean: 7, headTilt: 22, look: 0, bob: 10 },
  cheer: { lSh: 120, lEl: 70, rSh: 165, rEl: 10, lLeg: 10, rLeg: 10, lean: 0, headTilt: 5, look: 0.2, bob: -22 },
  namaste: { lSh: 26, lEl: 128, rSh: 26, rEl: 128, lLeg: 3, rLeg: 3, lean: 0, headTilt: 5, look: 0, bob: 0 },
  bow: { lSh: 26, lEl: 128, rSh: 26, rEl: 128, lLeg: 3, rLeg: 3, lean: 18, headTilt: 18, look: 0, bob: 10 },
  walk: { lSh: 20, lEl: 10, rSh: 20, rEl: 10, lLeg: 0, rLeg: 0, lean: 2, headTilt: 0, look: 0.6, bob: 0 },
} satisfies Record<string, Pose>;

export type PoseName = keyof typeof POSES;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export function mixPose(a: Pose, b: Pose, t: number): Pose {
  const k = Object.keys(a) as (keyof Pose)[];
  return Object.fromEntries(k.map((key) => [key, lerp(a[key], b[key], t)])) as Pose;
}

type Props = {
  look: Look;
  style: ToonStyle;
  pose: Pose;
  expression: Expression;
  /** frame for blinks, breathing and walk cycles */
  frame: number;
  walking?: boolean;
  /** hide legs (character behind a table/counter) */
  behind?: boolean;
  /** body height in px at scale 1 */
  height?: number;
  facing?: 1 | -1;
};

/** A jointed 2D character. Origin = between the feet. */
export const Character: React.FC<Props> = ({ look, style, pose, expression, frame, walking, behind, height = 760, facing = 1 }) => {
  const uid = useId().replace(/:/g, "");
  const H = height * (look.scale ?? 1);
  const headD = H / style.heads;
  const headR = headD / 2;
  const bodyH = H - headD;
  const legLen = bodyH * (style.heads < 3.5 ? 0.38 : 0.5);
  const torsoH = bodyH - legLen;
  const torsoW = Math.max(headD * (style.heads < 3.5 ? 0.95 : 0.82), H * 0.25);
  const armLen = torsoH * (style.heads < 3.5 ? 0.95 : 1.05);
  const limbW = Math.max(20, H * (style.heads < 3.5 ? 0.08 : 0.068));
  const sw = style.outlineWidth;
  const ink = style.outline;

  // breathing + walk cycle
  const breathe = Math.sin(frame / 18) * H * 0.004;
  const cycle = walking ? Math.sin(frame / 4.2) : 0;
  const lLeg = pose.lLeg + cycle * 22;
  const rLeg = pose.rLeg - cycle * 22;
  const lSh = pose.lSh - cycle * 16;
  const rSh = pose.rSh + cycle * 16;
  const bob = pose.bob + (walking ? -Math.abs(cycle) * H * 0.018 : 0);

  const hipY = -legLen + bob;
  const neckY = hipY - torsoH + breathe;
  const shY = neckY + torsoH * 0.1;
  const shX = torsoW * 0.46;

  const fill = (c: string, id: string) => (style.shading === "soft" ? `url(#${uid}-${id})` : c);
  const topFill = fill(look.top, "top");
  const skinFill = fill(look.skin, "skin");

  // arm geometry: angles from straight down, outward positive
  const arm = (side: -1 | 1, sh: number, el: number) => {
    const a1 = ((sh * Math.PI) / 180) * side;
    const ex = side * shX + Math.sin(a1) * armLen * 0.5;
    const ey = shY + Math.cos(a1) * armLen * 0.5;
    const a2 = a1 - ((el * Math.PI) / 180) * side;
    const hx = ex + Math.sin(a2) * armLen * 0.5;
    const hy = ey + Math.cos(a2) * armLen * 0.5;
    return { ex, ey, hx, hy };
  };
  const L = arm(-1, lSh, pose.lEl);
  const R = arm(1, rSh, pose.rEl);
  const leg = (side: -1 | 1, ang: number) => {
    const a = ((ang * Math.PI) / 180) * side;
    const fx = side * torsoW * 0.22 + Math.sin(a) * legLen;
    const fy = hipY + Math.cos(a) * legLen;
    return { fx, fy };
  };
  const LL = leg(-1, lLeg);
  const RL = leg(1, rLeg);

  const limb = (x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, color: string) => (
    <path d={`M${x1} ${y1} L${x2} ${y2} L${x3} ${y3}`} fill="none" stroke={color} strokeWidth={limbW} strokeLinecap="round" strokeLinejoin="round" />
  );
  const limbOutline = (x1: number, y1: number, x2: number, y2: number, x3: number, y3: number) => (
    <path d={`M${x1} ${y1} L${x2} ${y2} L${x3} ${y3}`} fill="none" stroke={ink} strokeWidth={limbW + sw * 2} strokeLinecap="round" strokeLinejoin="round" />
  );
  const joint = (x: number, y: number) =>
    style.joints ? (
      <g>
        <circle cx={x} cy={y} r={limbW * 0.42} fill={shade(look.top, -0.25)} stroke={ink} strokeWidth={sw * 0.5} />
        <circle cx={x} cy={y} r={limbW * 0.12} fill={style.palette.gold} />
      </g>
    ) : null;
  const hand = (x: number, y: number) => <circle cx={x} cy={y} r={limbW * 0.62} fill={skinFill} stroke={ink} strokeWidth={sw} />;

  // face
  const blink = frame % 95 > 90 || expression === "sleepy";
  const fx = pose.look * headR * 0.28;
  const eyeY = -headR * 0.05;
  const eyeDX = headR * 0.36;
  const eyeR = headR * (style.heads < 3.5 ? 0.13 : 0.085);
  const eye = (x: number) => {
    if (blink || expression === "happy") {
      const up = expression === "happy" ? -1 : 1;
      return <path d={`M${x - eyeR} ${eyeY} Q${x} ${eyeY + up * eyeR * 1.2} ${x + eyeR} ${eyeY}`} fill="none" stroke={ink} strokeWidth={sw * 0.8} strokeLinecap="round" />;
    }
    const big = expression === "surprised" ? 1.35 : 1;
    if (style.id === "folk")
      return (
        <g>
          <path d={`M${x - eyeR * 1.8} ${eyeY} Q${x} ${eyeY - eyeR * 1.3} ${x + eyeR * 1.8} ${eyeY} Q${x} ${eyeY + eyeR * 1.1} ${x - eyeR * 1.8} ${eyeY} Z`} fill="#fff" stroke={ink} strokeWidth={sw * 0.6} />
          <circle cx={x + fx * 0.3} cy={eyeY} r={eyeR * 0.6} fill={ink} />
        </g>
      );
    return (
      <g>
        <ellipse cx={x} cy={eyeY} rx={eyeR * big} ry={eyeR * 1.25 * big} fill={ink} />
        <circle cx={x + eyeR * 0.35} cy={eyeY - eyeR * 0.45} r={eyeR * 0.35} fill="#fff" />
      </g>
    );
  };
  const brow = (side: -1 | 1) => {
    const x = side * eyeDX + fx;
    const y = eyeY - eyeR * 2.4;
    const tilt = { worried: 0.5, sad: 0.4, angry: -0.6, pain: 0.55, surprised: 0, determined: -0.35 }[expression as string] ?? 0;
    const lift = expression === "surprised" ? -eyeR * 0.9 : 0;
    return <path d={`M${x - eyeR * 1.4} ${y + lift + side * tilt * eyeR * -1.2} L${x + eyeR * 1.4} ${y + lift + side * tilt * eyeR * 1.2}`} stroke={look.hairColor === "#FFFFFF" ? ink : shade(look.hairColor, -0.2)} strokeWidth={sw * 0.9} strokeLinecap="round" />;
  };
  const mouthY = headR * 0.42;
  const mouth = (() => {
    const w = headR * 0.32;
    switch (expression) {
      case "happy":
        return <path d={`M${fx - w} ${mouthY - 4} Q${fx} ${mouthY + w * 1.1} ${fx + w} ${mouthY - 4} Z`} fill={shade(look.skin, -0.55)} stroke={ink} strokeWidth={sw * 0.6} />;
      case "surprised":
        return <ellipse cx={fx} cy={mouthY + 6} rx={w * 0.4} ry={w * 0.55} fill={shade(look.skin, -0.55)} stroke={ink} strokeWidth={sw * 0.6} />;
      case "sad":
      case "worried":
      case "pain":
        return <path d={`M${fx - w * 0.8} ${mouthY + w * 0.35} Q${fx} ${mouthY - w * 0.35} ${fx + w * 0.8} ${mouthY + w * 0.35}`} fill="none" stroke={ink} strokeWidth={sw * 0.8} strokeLinecap="round" />;
      case "angry":
      case "determined":
        return <path d={`M${fx - w * 0.7} ${mouthY} L${fx + w * 0.7} ${mouthY}`} stroke={ink} strokeWidth={sw * 0.8} strokeLinecap="round" />;
      case "sleepy":
        return <ellipse cx={fx} cy={mouthY + 4} rx={w * 0.25} ry={w * 0.2} fill={shade(look.skin, -0.5)} />;
      default:
        return <path d={`M${fx - w * 0.6} ${mouthY} Q${fx} ${mouthY + w * 0.55} ${fx + w * 0.6} ${mouthY}`} fill="none" stroke={ink} strokeWidth={sw * 0.8} strokeLinecap="round" />;
    }
  })();

  const hair = (() => {
    const c = look.hairColor;
    switch (look.hair) {
      case "bald":
        return <path d={`M${-headR * 0.98} ${-headR * 0.05} Q${-headR} ${-headR * 0.6} ${-headR * 0.55} ${-headR * 0.55} M${headR * 0.98} ${-headR * 0.05} Q${headR} ${-headR * 0.6} ${headR * 0.55} ${-headR * 0.55}`} stroke={c} strokeWidth={headR * 0.2} fill="none" strokeLinecap="round" />;
      case "bun":
        return (
          <g fill={c} stroke={ink} strokeWidth={sw}>
            <circle cx={0} cy={-headR * 1.02} r={headR * 0.38} />
            <path d={`M${-headR} ${-headR * 0.05} Q${-headR * 1.02} ${-headR * 1.05} 0 ${-headR * 1.02} Q${headR * 1.02} ${-headR * 1.05} ${headR} ${-headR * 0.05} Q${headR * 0.5} ${-headR * 0.62} 0 ${-headR * 0.55} Q${-headR * 0.5} ${-headR * 0.62} ${-headR} ${-headR * 0.05} Z`} />
          </g>
        );
      case "ponytail":
      case "long":
        return (
          <g fill={c} stroke={ink} strokeWidth={sw}>
            <path d={`M${-headR * 1.02} ${-headR * 0.1} Q${-headR * 1.15} ${headR * (look.hair === "long" ? 1.5 : 0.6)} ${-headR * 0.7} ${headR * (look.hair === "long" ? 1.7 : 0.5)} L${-headR * 0.75} 0 Z`} />
            <path d={`M${headR * 1.02} ${-headR * 0.1} Q${headR * 1.15} ${headR * (look.hair === "long" ? 1.5 : 0.6)} ${headR * 0.7} ${headR * (look.hair === "long" ? 1.7 : 0.5)} L${headR * 0.75} 0 Z`} />
            <path d={`M${-headR} ${-headR * 0.05} Q${-headR * 1.02} ${-headR * 1.08} 0 ${-headR * 1.04} Q${headR * 1.02} ${-headR * 1.08} ${headR} ${-headR * 0.05} Q${headR * 0.3} ${-headR * 0.7} ${-headR * 0.2} ${-headR * 0.5} Q${-headR * 0.6} ${-headR * 0.45} ${-headR} ${-headR * 0.05} Z`} />
          </g>
        );
      case "crown":
        return (
          <g stroke={ink} strokeWidth={sw}>
            <path d={`M${-headR} ${-headR * 0.05} Q${-headR} ${-headR * 0.9} 0 ${-headR * 0.95} Q${headR} ${-headR * 0.9} ${headR} ${-headR * 0.05} Q0 ${-headR * 0.5} ${-headR} ${-headR * 0.05} Z`} fill={c} />
            <path d={`M${-headR * 0.7} ${-headR * 0.75} L${-headR * 0.55} ${-headR * 1.75} L${-headR * 0.2} ${-headR * 1.15} L0 ${-headR * 1.95} L${headR * 0.2} ${-headR * 1.15} L${headR * 0.55} ${-headR * 1.75} L${headR * 0.7} ${-headR * 0.75} Z`} fill={style.palette.gold} />
            <circle cx={0} cy={-headR * 1.1} r={headR * 0.12} fill={style.palette.accent} />
          </g>
        );
      case "turban":
        return (
          <g stroke={ink} strokeWidth={sw} fill={style.palette.accent}>
            <path d={`M${-headR * 1.05} ${-headR * 0.2} Q${-headR * 1.1} ${-headR * 1.35} 0 ${-headR * 1.35} Q${headR * 1.1} ${-headR * 1.35} ${headR * 1.05} ${-headR * 0.2} Q0 ${-headR * 0.55} ${-headR * 1.05} ${-headR * 0.2} Z`} />
            <circle cx={headR * 0.1} cy={-headR * 0.75} r={headR * 0.13} fill={style.palette.gold} />
          </g>
        );
      default:
        return <path d={`M${-headR * 1.02} ${-headR * 0.02} Q${-headR * 1.05} ${-headR * 1.1} 0 ${-headR * 1.06} Q${headR * 1.05} ${-headR * 1.1} ${headR * 1.02} ${-headR * 0.02} Q${headR * 0.8} ${-headR * 0.55} ${headR * 0.1} ${-headR * 0.62} Q${-headR * 0.6} ${-headR * 0.6} ${-headR * 1.02} ${-headR * 0.02} Z`} fill={c} stroke={ink} strokeWidth={sw} />;
    }
  })();

  const torsoPath = `M${-torsoW * 0.5} ${hipY} L${-torsoW * 0.47} ${neckY + torsoH * 0.2} Q${-torsoW * 0.45} ${neckY} ${-torsoW * 0.15} ${neckY} L${torsoW * 0.15} ${neckY} Q${torsoW * 0.45} ${neckY} ${torsoW * 0.47} ${neckY + torsoH * 0.2} L${torsoW * 0.5} ${hipY} Z`;

  return (
    <g transform={`scale(${facing} 1) rotate(${pose.lean} 0 ${hipY})`}>
      <defs>
        <radialGradient id={`${uid}-top`} cx="35%" cy="30%" r="80%">
          <stop offset="0%" stopColor={shade(look.top, 0.25)} />
          <stop offset="100%" stopColor={shade(look.top, -0.2)} />
        </radialGradient>
        <radialGradient id={`${uid}-skin`} cx="35%" cy="30%" r="80%">
          <stop offset="0%" stopColor={shade(look.skin, 0.2)} />
          <stop offset="100%" stopColor={shade(look.skin, -0.15)} />
        </radialGradient>
        <clipPath id={`${uid}-torso`}>
          <path d={torsoPath} />
        </clipPath>
        <pattern id={`${uid}-pat`} width={limbW * 1.6} height={limbW * 1.6} patternUnits="userSpaceOnUse">
          {look.pattern === "stripes" ? <rect width={limbW * 0.5} height={limbW * 1.6} fill={shade(look.top, -0.25)} /> : <circle cx={limbW * 0.8} cy={limbW * 0.8} r={limbW * 0.22} fill={style.palette.gold} />}
        </pattern>
      </defs>
      {/* legs */}
      {!behind && (
        <g>
          {limbOutline(-torsoW * 0.22, hipY, (-torsoW * 0.22 + LL.fx) / 2, (hipY + LL.fy) / 2, LL.fx, LL.fy)}
          {limbOutline(torsoW * 0.22, hipY, (torsoW * 0.22 + RL.fx) / 2, (hipY + RL.fy) / 2, RL.fx, RL.fy)}
          {limb(-torsoW * 0.22, hipY, (-torsoW * 0.22 + LL.fx) / 2, (hipY + LL.fy) / 2, LL.fx, LL.fy, look.bottom)}
          {limb(torsoW * 0.22, hipY, (torsoW * 0.22 + RL.fx) / 2, (hipY + RL.fy) / 2, RL.fx, RL.fy, look.bottom)}
          {[LL, RL].map((f, i) => (
            <ellipse key={i} cx={f.fx + (i ? 1 : -1) * limbW * 0.35} cy={f.fy - limbW * 0.15} rx={limbW * 1.05} ry={limbW * 0.5} fill={ink} />
          ))}
          {joint(-torsoW * 0.22, hipY)}
          {joint(torsoW * 0.22, hipY)}
        </g>
      )}
      {/* back arm */}
      {limbOutline(-shX, shY, L.ex, L.ey, L.hx, L.hy)}
      {limb(-shX, shY, L.ex, L.ey, L.hx, L.hy, look.coat ? "#F4F4F2" : look.top)}
      {joint(-shX, shY)}
      {joint(L.ex, L.ey)}
      {hand(L.hx, L.hy)}
      {/* torso */}
      <path d={torsoPath} fill={look.coat ? "#F4F4F2" : topFill} stroke={ink} strokeWidth={sw} strokeLinejoin="round" />
      {look.pattern && look.pattern !== "none" && <path d={torsoPath} fill={`url(#${uid}-pat)`} opacity={0.8} />}
      {look.coat && <path d={`M${-torsoW * 0.12} ${neckY} L0 ${hipY} L${torsoW * 0.12} ${neckY}`} fill={look.top} stroke={ink} strokeWidth={sw * 0.6} />}
      {style.shading === "cel" && <rect x={torsoW * 0.1} y={neckY} width={torsoW} height={torsoH} fill="#000" opacity={0.22} clipPath={`url(#${uid}-torso)`} />}
      {look.dupatta && <path d={`M${-torsoW * 0.45} ${neckY + torsoH * 0.1} Q0 ${neckY + torsoH * 0.55} ${torsoW * 0.5} ${hipY - torsoH * 0.1}`} fill="none" stroke={look.dupatta} strokeWidth={limbW * 0.9} strokeLinecap="round" />}
      {/* head */}
      <g transform={`translate(0 ${neckY - headR * 0.92}) rotate(${pose.headTilt})`}>
        <rect x={-headR * 0.22} y={headR * 0.7} width={headR * 0.44} height={headR * 0.4} fill={skinFill} stroke={ink} strokeWidth={sw * 0.6} />
        {(look.hair === "long" || look.hair === "ponytail") && hair}
        <ellipse cx={0} cy={0} rx={headR} ry={headR * (style.id === "folk" ? 1.08 : 1)} fill={skinFill} stroke={ink} strokeWidth={sw} />
        {style.shading === "cel" && <path d={`M${headR * 0.25} ${-headR * 0.95} A${headR} ${headR} 0 0 1 ${headR * 0.25} ${headR * 0.95} Q${headR * 0.6} 0 ${headR * 0.25} ${-headR * 0.95} Z`} fill="#000" opacity={0.18} />}
        {/* ears */}
        {[-1, 1].map((s) => (
          <ellipse key={s} cx={s * headR * 0.98} cy={headR * 0.05} rx={headR * 0.14} ry={headR * 0.2} fill={skinFill} stroke={ink} strokeWidth={sw * 0.6} />
        ))}
        {look.hair !== "long" && look.hair !== "ponytail" && hair}
        {(look.hair === "long" || look.hair === "ponytail") && (
          <path d={`M${-headR} ${-headR * 0.05} Q${-headR * 1.02} ${-headR * 1.08} 0 ${-headR * 1.04} Q${headR * 1.02} ${-headR * 1.08} ${headR} ${-headR * 0.05} Q${headR * 0.3} ${-headR * 0.7} ${-headR * 0.2} ${-headR * 0.5} Q${-headR * 0.6} ${-headR * 0.45} ${-headR} ${-headR * 0.05} Z`} fill={look.hairColor} stroke={ink} strokeWidth={sw} />
        )}
        <g transform={`translate(${fx} 0)`}>
          {brow(-1)}
          {brow(1)}
          {eye(-eyeDX)}
          {eye(eyeDX)}
        </g>
        {/* cheeks */}
        {style.heads < 3.5 && [-1, 1].map((s) => <ellipse key={s} cx={s * headR * 0.55 + fx} cy={headR * 0.28} rx={headR * 0.13} ry={headR * 0.08} fill="#E8837A" opacity={0.55} />)}
        <path d={`M${fx} ${headR * 0.05} Q${fx + headR * 0.08} ${headR * 0.22} ${fx - headR * 0.02} ${headR * 0.26}`} fill="none" stroke={shade(look.skin, -0.35)} strokeWidth={sw * 0.6} strokeLinecap="round" />
        {look.moustache && <path d={`M${fx - headR * 0.32} ${mouthY - headR * 0.08} Q${fx} ${mouthY - headR * 0.22} ${fx + headR * 0.32} ${mouthY - headR * 0.08} Q${fx} ${mouthY - headR * 0.02} ${fx - headR * 0.32} ${mouthY - headR * 0.08} Z`} fill={look.hairColor} stroke={ink} strokeWidth={sw * 0.4} />}
        {look.beard && <path d={`M${-headR * 0.75} ${headR * 0.15} Q${-headR * 0.6} ${headR * 1.2} 0 ${headR * 1.25} Q${headR * 0.6} ${headR * 1.2} ${headR * 0.75} ${headR * 0.15} Q0 ${headR * 0.75} ${-headR * 0.75} ${headR * 0.15} Z`} fill={look.hairColor} stroke={ink} strokeWidth={sw * 0.6} />}
        {mouth}
        {look.bindi && <circle cx={fx * 0.6} cy={-headR * 0.38} r={headR * 0.055} fill={style.palette.accent} />}
        {look.glasses && (
          <g transform={`translate(${fx} 0)`} fill="none" stroke={ink} strokeWidth={sw * 0.7}>
            <circle cx={-eyeDX} cy={eyeY} r={eyeR * 2.2} />
            <circle cx={eyeDX} cy={eyeY} r={eyeR * 2.2} />
            <path d={`M${-eyeDX + eyeR * 2.2} ${eyeY} L${eyeDX - eyeR * 2.2} ${eyeY}`} />
          </g>
        )}
      </g>
      {/* front arm */}
      {limbOutline(shX, shY, R.ex, R.ey, R.hx, R.hy)}
      {limb(shX, shY, R.ex, R.ey, R.hx, R.hy, look.coat ? "#F4F4F2" : look.top)}
      {joint(shX, shY)}
      {joint(R.ex, R.ey)}
      {hand(R.hx, R.hy)}
    </g>
  );
};

/** Where the right hand ends up (to attach held props). */
export function handPosition(look: Look, style: ToonStyle, pose: Pose, height = 760) {
  const H = height * (look.scale ?? 1);
  const headD = H / style.heads;
  const bodyH = H - headD;
  const legLen = bodyH * (style.heads < 3.5 ? 0.38 : 0.5);
  const torsoH = bodyH - legLen;
  const torsoW = Math.max(headD * (style.heads < 3.5 ? 0.95 : 0.82), H * 0.25);
  const armLen = torsoH * (style.heads < 3.5 ? 0.95 : 1.05);
  const neckY = -legLen + pose.bob - torsoH;
  const shY = neckY + torsoH * 0.1;
  const a1 = (pose.rSh * Math.PI) / 180;
  const ex = torsoW * 0.46 + Math.sin(a1) * armLen * 0.5;
  const ey = shY + Math.cos(a1) * armLen * 0.5;
  const a2 = a1 - (pose.rEl * Math.PI) / 180;
  return { x: ex + Math.sin(a2) * armLen * 0.5, y: ey + Math.cos(a2) * armLen * 0.5 };
}
