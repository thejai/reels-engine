import { theme } from "../lib/theme";

export const Clock: React.FC<{ size: number; hour: number; minute: number; ring?: string }> = ({
  size,
  hour,
  minute,
  ring = theme.white,
}) => {
  const minAngle = minute * 6;
  const hourAngle = (hour % 12) * 30 + minute * 0.5;
  return (
    <svg width={size} height={size} viewBox="0 0 200 200">
      <circle cx={100} cy={100} r={92} fill="rgba(255,255,255,0.06)" stroke={ring} strokeWidth={8} />
      {Array.from({ length: 12 }, (_, i) => (
        <line
          key={i}
          x1={100}
          y1={20}
          x2={100}
          y2={i % 3 === 0 ? 36 : 30}
          stroke={ring}
          strokeWidth={i % 3 === 0 ? 6 : 3}
          strokeLinecap="round"
          transform={`rotate(${i * 30} 100 100)`}
          opacity={0.8}
        />
      ))}
      <line x1={100} y1={100} x2={100} y2={52} stroke={theme.yellow} strokeWidth={9} strokeLinecap="round" transform={`rotate(${hourAngle} 100 100)`} />
      <line x1={100} y1={100} x2={100} y2={34} stroke={ring} strokeWidth={5} strokeLinecap="round" transform={`rotate(${minAngle} 100 100)`} />
      <circle cx={100} cy={100} r={8} fill={theme.yellow} />
    </svg>
  );
};

/** awake: 0 = eyes closed & droopy, 1 = eyes open & smiling. */
export const Face: React.FC<{ size: number; awake: number }> = ({ size, awake }) => {
  const eyeOpen = Math.max(0.08, awake);
  const smile = -6 + awake * 26;
  return (
    <svg width={size} height={size} viewBox="0 0 200 200">
      <circle cx={100} cy={100} r={88} fill="#f2c48d" />
      {/* hair / cap */}
      <path d="M22 88 Q30 18 100 14 Q170 18 178 88 Q150 52 100 50 Q50 52 22 88 Z" fill="#c9c9cf" />
      {/* glasses */}
      <circle cx={68} cy={100} r={24} fill="none" stroke="#3a2a1a" strokeWidth={5} />
      <circle cx={132} cy={100} r={24} fill="none" stroke="#3a2a1a" strokeWidth={5} />
      <line x1={92} y1={100} x2={108} y2={100} stroke="#3a2a1a" strokeWidth={5} />
      <ellipse cx={68} cy={102} rx={9} ry={9 * eyeOpen} fill="#2b1d12" />
      <ellipse cx={132} cy={102} rx={9} ry={9 * eyeOpen} fill="#2b1d12" />
      {/* moustache */}
      <path d="M70 138 Q100 124 130 138 Q100 132 70 138 Z" fill="#8c8c94" />
      <path d={`M78 150 Q100 ${150 + smile} 122 150`} fill="none" stroke="#7a3b2a" strokeWidth={6} strokeLinecap="round" />
    </svg>
  );
};

export const Cup: React.FC<{ size: number; steam: number }> = ({ size, steam }) => (
  <svg width={size} height={size} viewBox="0 0 200 200">
    {[60, 95, 130].map((x, i) => (
      <path
        key={x}
        d={`M${x} 60 q-12 -14 0 -28 q12 -14 0 -28`}
        fill="none"
        stroke="rgba(255,255,255,0.55)"
        strokeWidth={6}
        strokeLinecap="round"
        transform={`translate(0 ${-((steam * 20 + i * 7) % 20)})`}
        opacity={0.4 + 0.6 * Math.abs(Math.sin(steam + i))}
      />
    ))}
    <path d="M30 70 H160 L148 170 Q146 186 130 186 H60 Q44 186 42 170 Z" fill="#f4f1ec" />
    <path d="M160 92 Q196 92 192 124 Q188 152 152 150" fill="none" stroke="#f4f1ec" strokeWidth={14} />
    <ellipse cx={95} cy={74} rx={62} ry={10} fill="#b07a4f" />
  </svg>
);

export const Biscuit: React.FC<{ size: number }> = ({ size }) => (
  <svg width={size} height={size} viewBox="0 0 100 100">
    <circle cx={50} cy={50} r={44} fill="#e0a85a" stroke="#c4873c" strokeWidth={5} />
    {[
      [35, 35],
      [62, 32],
      [50, 52],
      [32, 64],
      [66, 66],
    ].map(([x, y]) => (
      <circle key={`${x}-${y}`} cx={x} cy={y} r={4} fill="#a86c2c" />
    ))}
  </svg>
);

export const Cross: React.FC<{ size: number }> = ({ size }) => (
  <svg width={size} height={size} viewBox="0 0 100 100">
    <circle cx={50} cy={50} r={46} fill={theme.red} />
    <path d="M32 32 L68 68 M68 32 L32 68" stroke="#fff" strokeWidth={11} strokeLinecap="round" />
  </svg>
);

export const Check: React.FC<{ size: number; color?: string }> = ({ size, color = theme.green }) => (
  <svg width={size} height={size} viewBox="0 0 100 100">
    <circle cx={50} cy={50} r={46} fill={color} />
    <path d="M28 52 L44 67 L73 36" fill="none" stroke="#0b1a10" strokeWidth={11} strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const Sparkle: React.FC<{ size: number; color?: string }> = ({ size, color = theme.yellow }) => (
  <svg width={size} height={size} viewBox="0 0 100 100">
    <path d="M50 0 Q56 44 100 50 Q56 56 50 100 Q44 56 0 50 Q44 44 50 0 Z" fill={color} />
  </svg>
);

export const Walker: React.FC<{ size: number; phase: number }> = ({ size, phase }) => {
  const swing = Math.sin(phase) * 22;
  return (
    <svg width={size} height={size} viewBox="0 0 100 100">
      <circle cx={52} cy={16} r={10} fill={theme.white} />
      <line x1={50} y1={28} x2={46} y2={58} stroke={theme.white} strokeWidth={8} strokeLinecap="round" />
      <line x1={49} y1={36} x2={49 + swing * 0.8} y2={52} stroke={theme.white} strokeWidth={7} strokeLinecap="round" />
      <line x1={46} y1={58} x2={46 + swing} y2={90} stroke={theme.white} strokeWidth={8} strokeLinecap="round" />
      <line x1={46} y1={58} x2={46 - swing} y2={90} stroke={theme.white} strokeWidth={8} strokeLinecap="round" />
    </svg>
  );
};

export const Plate: React.FC<{ size: number }> = ({ size }) => (
  <svg width={size} height={size} viewBox="0 0 100 100">
    <circle cx={50} cy={50} r={46} fill="#f4f1ec" />
    <circle cx={50} cy={50} r={34} fill="none" stroke="#ddd6cc" strokeWidth={3} />
    <path d="M24 50 A26 26 0 0 1 50 24 L50 50 Z" fill="#3fa34d" />
    <path d="M50 24 A26 26 0 0 1 76 50 L50 50 Z" fill="#e7a93c" />
    <path d="M24 50 A26 26 0 0 0 76 50 Z" fill="#d8c3a0" opacity={0.6} />
  </svg>
);

export const CommentBubble: React.FC<{ size: number }> = ({ size }) => (
  <svg width={size} height={size} viewBox="0 0 100 100">
    <path d="M50 8 C24 8 6 25 6 46 C6 58 12 68 22 75 L18 94 L40 82 C43 83 47 84 50 84 C76 84 94 67 94 46 C94 25 76 8 50 8 Z" fill="none" stroke={theme.white} strokeWidth={7} strokeLinejoin="round" />
  </svg>
);

export const Bookmark: React.FC<{ size: number }> = ({ size }) => (
  <svg width={size} height={size} viewBox="0 0 100 100">
    <path d="M24 8 H76 V92 L50 70 L24 92 Z" fill="none" stroke={theme.white} strokeWidth={8} strokeLinejoin="round" />
  </svg>
);
