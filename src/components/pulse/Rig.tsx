import type { DeviceId } from "@/lib/pulse/data";
import type { SVGProps } from "react";
import { BandBody, WatchCase, type ScreenProps } from "./Devices";

/**
 * Forearm, hand and worn device, drawn in local coordinates: wrist at (0,0),
 * forearm toward -x, hand toward +x. The whole rig is rotated and scaled as one.
 */
export const RIG = {
  watch: { rot: -18, k: 0.85, cx: 0.4, cy: 0.58 },
  band: { rot: -18, k: 0.85, cx: 0.4, cy: 0.58 },
  ring: { rot: -18, k: 0.85, cx: 0, cy: 0.6 },
} as const;

// Flat comic style: one skin colour, one shadow tone, one outline colour
const SKIN = {
  light: { base: "#E2AE86", shade: "#C68D66", line: "#8E5F42" },
  dark: { base: "#B98E73", shade: "#9A735C", line: "#5E4334" },
};
// Forearm tapers from elbow (half-width ~186) to wrist (~142)
const ARM = "M -1600 -186 C -900 -176 -300 -150 20 -142 L 20 142 C -300 152 -900 178 -1600 190 Z";
const PALM = "M 0 -142 C 90 -150 190 -158 248 -138 C 292 -118 292 118 256 140 C 200 166 90 160 0 145 Z";
// little, ring, middle, index (index is next to the thumb at +y)
const FINGERS = [
  { y: -100, w: 60, len: 158, ang: -5 },
  { y: -38, w: 66, len: 200, ang: -1 },
  { y: 28, w: 70, len: 222, ang: 3 },
  { y: 94, w: 64, len: 200, ang: 7 },
];
const KX = 236;
const RING_D = 72; // ring sits this far along the index finger
const IDX = FINGERS[3]!;
const RING_AT = {
  x: KX + RING_D * Math.cos((IDX.ang * Math.PI) / 180),
  y: IDX.y + RING_D * Math.sin((IDX.ang * Math.PI) / 180),
};

/** Every skin shape, as plain elements so they work inside a clipPath too. */
function skinShapes(props: SVGProps<SVGPathElement & SVGRectElement>) {
  const digit = (key: string, x: number, y: number, ang: number, w: number, len: number, curl: number) => {
    const t = `translate(${x} ${y}) rotate(${ang})`;
    const p = len * 0.56;
    return [
      <rect key={key + "a"} {...props} transform={t} x={-40} y={-w / 2} width={p + 40 + w / 2} height={w} rx={w / 2} />,
      <rect key={key + "b"} {...props} transform={`${t} translate(${p} 0) rotate(${curl})`} x={-w / 2} y={-w * 0.46} width={len - p + w * 0.4} height={w * 0.92} rx={w * 0.46} />,
    ];
  };
  return [
    <path key="arm" {...props} d={ARM} />,
    ...digit("t", 120, 120, 42, 64, 168, 16),
    ...FINGERS.flatMap((f, i) => digit("f" + i, KX, f.y, f.ang, f.w, f.len, 22)),
    <path key="palm" {...props} d={PALM} />,
  ];
}

export function Rig({ device, dark, x, y, s, screen, buzz }: { device: DeviceId; dark: boolean; x: number; y: number; s: number; screen: ScreenProps; buzz: number }) {
  const c = dark ? SKIN.dark : SKIN.light;
  const { rot } = RIG[device];
  const strap = dark ? ["#3b4742", "#61716a"] : ["#4a5751", "#76877f"];
  const ringRot = IDX.ang;
  return (
    <div className="pointer-events-none absolute" style={{ left: x, top: y, transform: `scale(${s}) rotate(${rot}deg)`, transformOrigin: "0 0" }}>
      <svg className="absolute overflow-visible" style={{ left: -1700, top: -900 }} width="2600" height="1800" viewBox="-1700 -900 2600 1800" aria-hidden>
        <defs>
          <linearGradient id="rig-strap" gradientUnits="userSpaceOnUse" x1="0" y1="-160" x2="0" y2="160">
            <stop offset="0" stopColor="#1f2724" /><stop offset=".2" stopColor={strap[0]} /><stop offset=".35" stopColor={strap[1]} /><stop offset=".8" stopColor={strap[0]} /><stop offset="1" stopColor="#1f2724" />
          </linearGradient>
          <pattern id="rig-weave" width="9" height="9" patternUnits="userSpaceOnUse">
            <path d="M0 9 L9 0" stroke="#000" strokeOpacity=".16" strokeWidth="2" /><path d="M0 0 L9 9" stroke="#fff" strokeOpacity=".06" strokeWidth="1.5" />
          </pattern>
          <clipPath id="rig-arm"><path d={ARM} /></clipPath>
          <clipPath id="rig-skin">{skinShapes({})}</clipPath>
          <filter id="rig-soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="9" /></filter>
        </defs>

        {/* outline of the whole silhouette, then flat fill, then one shadow tone */}
        <g fill={c.line} stroke={c.line} strokeWidth="8" strokeLinejoin="round">{skinShapes({})}</g>
        <g fill={c.base}>{skinShapes({})}</g>
        <g clipPath="url(#rig-skin)" fill={c.shade}>
          <path d="M -1600 132 C -900 122 -300 100 30 96 C 150 100 230 128 700 170 L 700 500 L -1600 500 Z" />
        </g>

        {device === "ring" && (
          <g transform={`translate(${RING_AT.x} ${RING_AT.y}) rotate(${ringRot})`}>
            <g key={buzz} className="anim-buzz" style={{ transformBox: "fill-box", transformOrigin: "center" }}>
              <rect x={-16} y={-IDX.w / 2 - 7} width="32" height={IDX.w + 14} rx="11" fill="#2a3236" />
              <rect x={-10} y={-IDX.w / 2 - 3} width="8" height={IDX.w + 6} rx="4" fill="#9aa7ac" opacity=".7" />
            </g>
          </g>
        )}

        {device === "watch" && (
          <g clipPath="url(#rig-arm)">
            <rect x="-205" y="-220" width="190" height="440" fill="url(#rig-strap)" />
            <rect x="-205" y="-220" width="190" height="440" fill="url(#rig-weave)" />
            {[-195, -25].map((sx) => <line key={sx} x1={sx} y1="-200" x2={sx} y2="200" stroke="#b8c4be" strokeOpacity=".55" strokeWidth="2" strokeDasharray="8 6" />)}
            <rect x="-215" y="118" width="210" height="24" rx="7" fill="#33403a" />
            <rect x="-212" y="122" width="204" height="4" rx="2" fill="#d5dcdf" opacity=".55" />
          </g>
        )}
        {device === "band" && (
          <g clipPath="url(#rig-arm)">
            {/* slim strap wrapping across the wrist */}
            <rect x="-185" y="-220" width="90" height="440" fill="url(#rig-strap)" />
            <rect x="-185" y="-220" width="90" height="440" fill="url(#rig-weave)" />
            <ellipse cx="-140" cy="8" rx="90" ry="150" fill="#000" opacity=".25" filter="url(#rig-soft)" />
          </g>
        )}
      </svg>

      {device === "watch" && (
        <div className="absolute" style={{ left: -110, top: 0, transform: "translate(-50%, -50%)" }}><WatchCase {...screen} /></div>
      )}
      {device === "band" && (
        <div className="absolute" style={{ left: -140, top: 0, transform: "translate(-50%, -50%)" }}><BandBody {...screen} /></div>
      )}
      {device === "ring" && (
        <span key={buzz} className="absolute font-mono text-[18px] font-medium text-sleep anim-bzz" style={{ left: RING_AT.x - 10, top: RING_AT.y - 150 }}>bzz</span>
      )}
    </div>
  );
}

/** Screen position of the ring, for the Bluetooth line to the phone. */
export function ringPoint(x: number, y: number, s: number) {
  const t = (RIG.ring.rot * Math.PI) / 180;
  return { x: x + (RING_AT.x * Math.cos(t) - RING_AT.y * Math.sin(t)) * s, y: y + (RING_AT.x * Math.sin(t) + RING_AT.y * Math.cos(t)) * s };
}
