import type { DeviceId } from "@/lib/pulse/data";
import type { SVGProps } from "react";
import { BandBody, WatchCase, type ScreenProps } from "./Devices";

/**
 * Forearm, hand and worn device, drawn in local coordinates: wrist at (0,0),
 * forearm toward -x, hand toward +x. The whole rig is rotated and scaled as one.
 */
export const RIG = {
  watch: { rot: -18, k: 0.936, cx: 0.4, cy: 0.58 },
  band: { rot: -18, k: 0.936, cx: 0.4, cy: 0.58 },
  ring: { rot: -18, k: 0.936, cx: 0, cy: 0.6 },
} as const;

// Flat comic style: one skin colour, one shadow tone, one outline colour
const SKIN = {
  light: { base: "#E2AE86", shade: "#C68D66", line: "#8E5F42" },
  dark: { base: "#B98E73", shade: "#9A735C", line: "#5E4334" },
};
/** Skin is drawn in its own units and scaled by G, so the wrist is wide enough to show a strap around the device. */
const G = 1.3;
// Palm is the widest part (~±170); wrist ~±138 (about 82%), forearm widening gently toward the elbow
const ARM = "M -1600 -166 C -900 -160 -300 -146 20 -138 L 20 138 C -300 146 -900 160 -1600 170 Z";
const PALM = "M 0 -138 C 90 -150 190 -164 250 -146 C 296 -124 298 126 258 154 C 200 182 80 170 0 138 Z";
const KX = 236;
type Finger = { y: number; w: number; len: number; ang: number; curl: number };
// little, ring, middle, index (index is next to the thumb at +y): relaxed, slightly curled
const FINGERS: Finger[] = [
  { y: -100, w: 60, len: 158, ang: -5, curl: 22 },
  { y: -38, w: 66, len: 200, ang: -1, curl: 22 },
  { y: 28, w: 70, len: 222, ang: 3, curl: 22 },
  { y: 94, w: 64, len: 200, ang: 7, curl: 22 },
];
const IDX = FINGERS[3]!;
const THUMB: Finger = { y: 126, w: 64, len: 170, ang: 42, curl: 16 };
const RING_D = 72; // ring sits this far along the index finger
const RING_AT = {
  x: G * (KX + RING_D * Math.cos((IDX.ang * Math.PI) / 180)),
  y: G * (IDX.y + RING_D * Math.sin((IDX.ang * Math.PI) / 180)),
};

type ShapeProps = SVGProps<SVGPathElement & SVGRectElement>;
function digit(key: string, x: number, f: Finger, props: ShapeProps) {
  const t = `translate(${x} ${f.y}) rotate(${f.ang})`;
  const p = f.len * 0.56;
  return [
    <rect key={key + "a"} {...props} transform={t} x={-40} y={-f.w / 2} width={p + 40 + f.w / 2} height={f.w} rx={f.w / 2} />,
    <rect key={key + "b"} {...props} transform={`${t} translate(${p} 0) rotate(${f.curl})`} x={-f.w / 2} y={-f.w * 0.46} width={f.len - p + f.w * 0.4} height={f.w * 0.92} rx={f.w * 0.46} />,
  ];
}
/** Front skin shapes, as plain elements so they work inside a clipPath too. */
const frontShapes = (props: ShapeProps) => [
  <path key="arm" {...props} d={ARM} />,
  ...digit("t", 120, THUMB, props),
  ...FINGERS.flatMap((f, i) => digit("f" + i, KX, f, props)),
  <path key="palm" {...props} d={PALM} />,
];

type StrapColors = { base: string; shade: string; line: string; hi: string };
const WRIST = 138 * G;

/** Plain band strap (Band device). */
function Strap({ x, w, base, shade, line }: { x: number; w: number } & StrapColors) {
  const H = WRIST + 10;
  return (
    <g clipPath="url(#rig-arm)">
      <rect x={x} y={-H} width={w} height={2 * H} fill={base} stroke={line} strokeWidth="3" />
      <rect x={x} y={-H} width={w} height={46} fill={shade} />
      <rect x={x} y={H - 46} width={w} height={46} fill={shade} />
    </g>
  );
}

/** Silicone sport strap: two pieces leave the case lugs, taper and curve away over the wrist edges. */
function WatchStrap({ cx, base, shade, line, hi }: { cx: number } & StrapColors) {
  const lug = 124; // case edge (half-height) in rig units
  const edge = WRIST + 8;
  const piece = (dir: 1 | -1) => {
    const y0 = dir * (lug - 14), y1 = dir * (edge - 18), y2 = dir * (edge + 4);
    // wide at the lug, tapering, then foreshortened (narrower) as it bends round the wrist
    return `M ${cx - 88} ${y0} L ${cx + 88} ${y0} L ${cx + 80} ${y1} Q ${cx + 74} ${y2} ${cx + 58} ${y2} L ${cx - 58} ${y2} Q ${cx - 74} ${y2} ${cx - 80} ${y1} Z`;
  };
  return (
    <g clipPath="url(#rig-arm)">
      <defs>
        {([-1, 1] as const).map((d) => (
          <linearGradient key={d} id={`rig-strap${d}`} gradientUnits="userSpaceOnUse" x1="0" y1={d * lug} x2="0" y2={d * edge}>
            <stop offset="0" stopColor={base} /><stop offset=".55" stopColor={base} /><stop offset="1" stopColor={shade} />
          </linearGradient>
        ))}
      </defs>
      {/* soft contact shadow on the skin */}
      {([-1, 1] as const).map((d) => <path key={"s" + d} d={piece(d)} fill="#000" opacity=".22" filter="url(#rig-contact)" transform="translate(0 4)" />)}
      {([-1, 1] as const).map((d) => (
        <g key={d}>
          <path d={piece(d)} fill={`url(#rig-strap${d})`} stroke={line} strokeWidth="3" strokeLinejoin="round" />
          {/* darker sides where the silicone rolls over */}
          <path d={`M ${cx - 86} ${d * (lug - 14)} L ${cx - 78} ${d * (edge - 18)}`} stroke={shade} strokeWidth="10" strokeLinecap="round" />
          <path d={`M ${cx + 86} ${d * (lug - 14)} L ${cx + 78} ${d * (edge - 18)}`} stroke={shade} strokeWidth="10" strokeLinecap="round" />
          {/* soft highlight along the middle */}
          <path d={`M ${cx} ${d * (lug + 2)} L ${cx} ${d * (edge - 14)}`} stroke={hi} strokeOpacity=".45" strokeWidth="26" strokeLinecap="round" filter="url(#rig-contact)" />
          {/* dark connector where the strap meets the lug */}
          <rect x={cx - 84} y={d > 0 ? lug - 2 : -lug - 8} width="168" height="10" rx="4" fill="#1b2120" />
        </g>
      ))}
      {/* pin-and-tuck side (toward the hand): adjustment holes, one with the pin */}
      {[140, 151, 162, 173].map((yy, i) => <ellipse key={yy} cx={cx} cy={yy} rx="6.5" ry="4" fill={i === 0 ? "#c9d1d4" : line} opacity={i === 0 ? 1 : 0.75} />)}
      {/* plain piece (toward the elbow) carries the tuck loop */}
      <rect x={cx - 82} y={-(edge - 30)} width="164" height="16" rx="6" fill={shade} stroke={line} strokeWidth="2" />
    </g>
  );
}

export function Rig({ device, dark, x, y, s, screen, buzz }: { device: DeviceId; dark: boolean; x: number; y: number; s: number; screen: ScreenProps; buzz: number }) {
  const c = dark ? SKIN.dark : SKIN.light;
  const { rot } = RIG[device];
  const st = dark ? { base: "#55635c", shade: "#414c47", line: "#252d2a", hi: "#7d8c84" } : { base: "#73847b", shade: "#5b6a62", line: "#34403a", hi: "#a3b3aa" };
  return (
    <div className="pointer-events-none absolute" style={{ left: x, top: y, transform: `scale(${s}) rotate(${rot}deg)`, transformOrigin: "0 0" }}>
      <svg className="absolute overflow-visible" style={{ left: -2200, top: -1000 }} width="3400" height="2000" viewBox="-2200 -1000 3400 2000" aria-hidden>
        <defs>
          <filter id="rig-contact" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="5" /></filter>
          <clipPath id="rig-arm"><path d={ARM} transform={`scale(${G})`} /></clipPath>
          <clipPath id="rig-skin" transform={`scale(${G})`}>{frontShapes({})}</clipPath>
        </defs>

        <g transform={`scale(${G})`}>
          {/* outline of the front silhouette, then flat fill */}
          <g fill={c.line} stroke={c.line} strokeWidth="8" strokeLinejoin="round">{frontShapes({})}</g>
          <g fill={c.base}>{frontShapes({})}</g>
        </g>
        <g clipPath="url(#rig-skin)" fill={c.shade}>
          <path transform={`scale(${G})`} d="M -1600 128 C -900 120 -300 100 30 98 C 150 104 230 134 700 176 L 700 500 L -1600 500 Z" />
        </g>

        {device === "ring" && (
          <g transform={`translate(${RING_AT.x} ${RING_AT.y}) rotate(${IDX.ang}) scale(${G})`}>
            <g key={buzz} className="anim-buzz" style={{ transformBox: "fill-box", transformOrigin: "center" }}>
              <rect x={-16} y={-IDX.w / 2 - 7} width="32" height={IDX.w + 14} rx="11" fill="#2a3236" />
              <rect x={-10} y={-IDX.w / 2 - 3} width="8" height={IDX.w + 6} rx="4" fill="#9aa7ac" opacity=".7" />
            </g>
          </g>
        )}
        {device === "watch" && <WatchStrap cx={-185} {...st} />}
        {device === "band" && <Strap x={-232} w={92} {...st} />}
      </svg>

      {device === "watch" && (
        <div className="absolute" style={{ left: -185, top: 0, transform: "translate(-50%, -50%)" }}><div style={{ zoom: 0.84 }}><WatchCase {...screen} /></div></div>
      )}
      {device === "band" && (
        <div className="absolute" style={{ left: -186, top: 0, transform: "translate(-50%, -50%)" }}><BandBody {...screen} /></div>
      )}
      {device === "ring" && (
        <span key={buzz} className="absolute font-mono text-[18px] font-medium text-sleep anim-bzz" style={{ left: RING_AT.x - 10, top: -190 * G }}>bzz</span>
      )}
    </div>
  );
}

/** Screen position of the ring, for the Bluetooth line to the phone. */
export function ringPoint(x: number, y: number, s: number) {
  const t = (RIG.ring.rot * Math.PI) / 180;
  return { x: x + (RING_AT.x * Math.cos(t) - RING_AT.y * Math.sin(t)) * s, y: y + (RING_AT.x * Math.sin(t) + RING_AT.y * Math.cos(t)) * s };
}
