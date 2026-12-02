import type { DeviceId } from "@/lib/pulse/data";
import { BandBody, WatchCase, type ScreenProps } from "./Devices";

/**
 * Forearm, hand and worn device, drawn in local coordinates: wrist at (0,0),
 * forearm toward -x, hand toward +x. The whole rig is rotated and scaled as one.
 */
export const RIG = {
  watch: { rot: -18, k: 0.85, cx: 0.4, cy: 0.58 },
  band: { rot: -80, k: 0.8, cx: 0.45, cy: 0.6 },
  ring: { rot: -18, k: 0.85, cx: 0, cy: 0.6 },
} as const;
const RING_AT = { x: 450, y: 111 };

const SKIN = {
  light: { base: "#D9A884", hi: "#EAC3A2", shade: "#B4805F", line: "#9E6E50" },
  dark: { base: "#B38C74", hi: "#C6A189", shade: "#8C6B58", line: "#76584A" },
};
// Back of the hand, ending in one rounded knuckle bump per finger
const KB = [-190, -111, -29, 58, 150];
const KC = [-150, -72, 14, 104];
const HAND = `M 20 -199 C 140 -224 300 -232 372 -190 ${KC.map((y, i) => `Q 412 ${y} 372 ${KB[i + 1]}`).join(" ")} C 340 205 150 224 20 201 Z`;
const FINGERS = [
  { y: -150, w: 70, len: 175, ang: -9 },
  { y: -72, w: 82, len: 230, ang: -3 },
  { y: 14, w: 88, len: 255, ang: 1 },
  { y: 104, w: 84, len: 232, ang: 6 },
];

function Digit({ w, len, ring, buzz }: { w: number; len: number; ring?: boolean; buzz?: number }) {
  return (
    <>
      <rect x={-40} y={-w / 2} width={len + 40} height={w} rx={w / 2} fill="url(#rig-digit)" stroke="var(--rig-line)" strokeOpacity=".35" strokeWidth="2" />
      {[0.42, 0.72].map((f) => (
        <path key={f} d={`M ${len * f} ${-w * 0.28} q 7 ${w * 0.28} 0 ${w * 0.56}`} fill="none" stroke="var(--rig-line)" strokeOpacity=".45" strokeWidth="2.5" strokeLinecap="round" />
      ))}
      <rect x={len - 50} y={-w * 0.3} width="42" height={w * 0.6} rx={w * 0.28} fill="var(--rig-hi)" fillOpacity=".75" stroke="var(--rig-line)" strokeOpacity=".3" strokeWidth="1.5" />
      {ring && (
        <g key={buzz} className="anim-buzz" style={{ transformBox: "fill-box", transformOrigin: "center" }}>
          <rect x={RING_AT.x - 380 - 18} y={-w / 2 - 7} width="34" height={w + 14} rx="11" fill="#2a3236" />
          <rect x={RING_AT.x - 380 - 12} y={-w / 2 - 3} width="8" height={w + 6} rx="4" fill="#9aa7ac" opacity=".7" />
        </g>
      )}
    </>
  );
}

export function Rig({ device, dark, x, y, s, screen, buzz }: { device: DeviceId; dark: boolean; x: number; y: number; s: number; screen: ScreenProps; buzz: number }) {
  const c = dark ? SKIN.dark : SKIN.light;
  const { rot } = RIG[device];
  const arm = "M -1600 -250 C -900 -240 -300 -215 30 -198 C 50 -197 60 -190 60 -180 L 60 180 C 60 192 50 198 30 200 C -300 218 -900 245 -1600 258 Z";
  const strap = dark ? ["#3b4742", "#61716a"] : ["#4a5751", "#76877f"];
  return (
    <div className="pointer-events-none absolute" style={{ left: x, top: y, transform: `scale(${s}) rotate(${rot}deg)`, transformOrigin: "0 0", ["--rig-line" as string]: c.line, ["--rig-hi" as string]: c.hi }}>
      <svg className="absolute overflow-visible" style={{ left: -1700, top: -900 }} width="2600" height="1800" viewBox="-1700 -900 2600 1800" aria-hidden>
        <defs>
          <linearGradient id="rig-skin" gradientUnits="userSpaceOnUse" x1="0" y1="-255" x2="0" y2="255">
            <stop offset="0" stopColor={c.shade} /><stop offset=".16" stopColor={c.hi} /><stop offset=".45" stopColor={c.base} /><stop offset=".82" stopColor={c.base} /><stop offset="1" stopColor={c.shade} />
          </linearGradient>
          <linearGradient id="rig-digit" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={c.shade} /><stop offset=".25" stopColor={c.hi} /><stop offset=".6" stopColor={c.base} /><stop offset="1" stopColor={c.shade} />
          </linearGradient>
          <linearGradient id="rig-strap" gradientUnits="userSpaceOnUse" x1="0" y1="-215" x2="0" y2="215">
            <stop offset="0" stopColor="#1f2724" /><stop offset=".2" stopColor={strap[0]} /><stop offset=".35" stopColor={strap[1]} /><stop offset=".8" stopColor={strap[0]} /><stop offset="1" stopColor="#1f2724" />
          </linearGradient>
          <pattern id="rig-weave" width="9" height="9" patternUnits="userSpaceOnUse">
            <path d="M0 9 L9 0" stroke="#000" strokeOpacity=".16" strokeWidth="2" /><path d="M0 0 L9 9" stroke="#fff" strokeOpacity=".06" strokeWidth="1.5" />
          </pattern>
          <clipPath id="rig-arm"><path d={arm} /></clipPath>
          <filter id="rig-soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="9" /></filter>
        </defs>

        {/* thumb, then fingers, then the back of the hand over their bases */}
        <g transform="translate(150 175) rotate(32)"><Digit w={92} len={220} /></g>
        {FINGERS.map((f, i) => (
          <g key={i} transform={`translate(380 ${f.y}) rotate(${f.ang})`}><Digit w={f.w} len={f.len} ring={device === "ring" && i === 3} buzz={buzz} /></g>
        ))}
        <path d={arm} fill="url(#rig-skin)" />
        <path d={HAND} fill="url(#rig-skin)" />
        {FINGERS.map((f, i) => (
          <g key={i}>
            <ellipse cx="372" cy={f.y + 4} rx="28" ry={f.w * 0.34} fill={c.hi} opacity=".28" />
            <path d={`M 110 ${f.y * 0.55} L 340 ${f.y}`} stroke={c.hi} strokeOpacity=".14" strokeWidth="9" strokeLinecap="round" />
          </g>
        ))}
        {/* forearm highlight and wrist bone */}
        <path d="M -1500 -200 C -900 -190 -300 -172 -20 -160" fill="none" stroke={c.hi} strokeOpacity=".55" strokeWidth="22" strokeLinecap="round" filter="url(#rig-soft)" />
        <ellipse cx="4" cy="-190" rx="30" ry="9" fill={c.hi} opacity=".4" />
        <path d="M 5 -150 C 25 -60 25 60 5 150" fill="none" stroke={c.line} strokeOpacity=".18" strokeWidth="3" />

        {device === "watch" && (
          <g clipPath="url(#rig-arm)">
            <rect x="-205" y="-280" width="190" height="560" fill="url(#rig-strap)" />
            <rect x="-205" y="-280" width="190" height="560" fill="url(#rig-weave)" />
            {[-195, -25].map((sx) => <line key={sx} x1={sx} y1="-260" x2={sx} y2="260" stroke="#b8c4be" strokeOpacity=".55" strokeWidth="2" strokeDasharray="8 6" />)}
            <rect x="-215" y="166" width="210" height="28" rx="7" fill="#33403a" />
            <rect x="-212" y="171" width="204" height="4" rx="2" fill="#d5dcdf" opacity=".55" />
            <ellipse cx="-110" cy="14" rx="150" ry="168" fill="#000" opacity=".28" filter="url(#rig-soft)" />
          </g>
        )}
        {device === "band" && (
          <g clipPath="url(#rig-arm)">
            <rect x="-200" y="-280" width="120" height="560" fill="url(#rig-strap)" />
            <rect x="-200" y="-280" width="120" height="560" fill="url(#rig-weave)" />
            <ellipse cx="-140" cy="10" rx="210" ry="88" fill="#000" opacity=".28" filter="url(#rig-soft)" />
          </g>
        )}
      </svg>

      {device === "watch" && (
        <div className="absolute" style={{ left: -110, top: 0, transform: "translate(-50%, -50%)" }}><WatchCase {...screen} /></div>
      )}
      {device === "band" && (
        <div className="absolute" style={{ left: -140, top: 0, transform: "translate(-50%, -50%) rotate(90deg)" }}><BandBody {...screen} /></div>
      )}
      {device === "ring" && (
        <span key={buzz} className="absolute font-mono text-[18px] font-medium text-sleep anim-bzz" style={{ left: RING_AT.x - 10, top: RING_AT.y - 100 }}>bzz</span>
      )}
    </div>
  );
}

/** Screen position of the ring, for the Bluetooth line to the phone. */
export function ringPoint(x: number, y: number, s: number) {
  const t = (RIG.ring.rot * Math.PI) / 180;
  return { x: x + (RING_AT.x * Math.cos(t) - RING_AT.y * Math.sin(t)) * s, y: y + (RING_AT.x * Math.sin(t) + RING_AT.y * Math.cos(t)) * s };
}
