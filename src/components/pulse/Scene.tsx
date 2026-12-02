import type { ReactNode } from "react";
import type { SceneId } from "@/lib/pulse/data";

const W = 1300, H = 720;

const LIGHT = {
  homeWall: "#EEF1EC", sky: "#F9E9C9", frame: "#C7D2CF", hills: "#CFE0D4", floor: "#D9E1DD", sofa: "#E3D9EE", cushion: "#F6F8F7", pot: "#B9A58A", label: "#4E5F66",
  deskWall: "#E9EEEC", deskTop: "#C9B79C", deskEdge: "#B5A285", mug: "#F6F8F7", mugLine: "#C7D2CF", paper: "#F6F8F7", stand: "#4E5F66",
  stairWall: "#E7ECE6", stepA: "#D4DCD7", stepB: "#CBD5D0", stepEdge: "#B9C6C1", rail: "#8E670E",
};
const DUSK: typeof LIGHT = {
  homeWall: "#1B272C", sky: "#1A2850", frame: "#3A4E55", hills: "#22343A", floor: "#162125", sofa: "#33304A", cushion: "#3C4A50", pot: "#5E5244", label: "#A9BCB8",
  deskWall: "#1A262B", deskTop: "#4A3F33", deskEdge: "#3B3229", mug: "#3C4A50", mugLine: "#2E464D", paper: "#3C4A50", stand: "#2E3E46",
  stairWall: "#19252A", stepA: "#24343A", stepB: "#203035", stepEdge: "#2E464D", rail: "#B48A2E",
};

function Backdrop({ scene, dark }: { scene: SceneId; dark: boolean }) {
  const c = dark ? DUSK : LIGHT;
  if (scene === "home")
    return (
      <g>
        <rect width={W} height={H} fill={c.homeWall} />
        <rect x="770" y="60" width="380" height="300" rx="10" fill={c.sky} stroke={c.frame} strokeWidth="10" />
        <line x1="960" y1="60" x2="960" y2="360" stroke={c.frame} strokeWidth="8" />
        {dark ? (
          <g>
            <circle cx="1060" cy="160" r="38" fill="#E8E4D0" />
            <circle cx="1078" cy="148" r="34" fill={c.sky} />
            {[[820, 110], [880, 200], [1110, 250], [1000, 100]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="2.5" fill="#E8E4D0" />)}
          </g>
        ) : <circle cx="1060" cy="170" r="48" fill="#F3C877" />}
        <path d="M770 300 Q 870 240 960 290 T 1150 280 V 360 H 770 Z" fill={c.hills} />
        <rect x="0" y="520" width={W} height="200" fill={c.floor} />
        <rect x="60" y="400" width="560" height="160" rx="26" fill={c.sofa} />
        <rect x="80" y="380" width="200" height="70" rx="22" fill={c.cushion} />
        <g transform="translate(1200 430)">
          <rect x="-34" y="40" width="68" height="70" rx="10" fill={c.pot} />
          <path d="M0 40 C -60 -10 -40 -70 0 -40 C 30 -90 70 -20 0 40" fill="#13827B" opacity=".75" />
        </g>
        <text x="80" y="90" fontSize="22" fill={c.label} fontFamily="Atkinson Hyperlegible">07:12 · morning</text>
      </g>
    );
  if (scene === "desk")
    return (
      <g>
        <rect width={W} height={H} fill={c.deskWall} />
        <rect x="700" y="70" width="440" height="270" rx="16" fill="#16232A" />
        <rect x="720" y="90" width="400" height="230" rx="8" fill="#2E3E46" />
        {[0, 1, 2, 3, 4].map((i) => <rect key={i} x="745" y={115 + i * 38} width={300 - i * 40} height="14" rx="7" fill="#4E5F66" />)}
        <rect x="900" y="340" width="40" height="70" fill={c.stand} />
        <rect x="0" y="420" width={W} height="300" fill={c.deskTop} />
        <rect x="0" y="420" width={W} height="14" fill={c.deskEdge} />
        <rect x="1140" y="330" width="64" height="90" rx="10" fill={c.mug} stroke={c.mugLine} strokeWidth="4" />
        <path d="M1204 355 q 26 0 26 22 t -26 22" fill="none" stroke={c.mugLine} strokeWidth="6" />
        <rect x="80" y="360" width="260" height="60" rx="6" fill={c.paper} />
        <text x="80" y="90" fontSize="22" fill={c.label} fontFamily="Atkinson Hyperlegible">11:40 · at the desk, sitting</text>
      </g>
    );
  return (
    <g>
      <rect width={W} height={H} fill={c.stairWall} />
      {Array.from({ length: 8 }, (_, i) => (
        <g key={i}>
          <rect x={i * 170 - 40} y={H - 90 - i * 70} width={W} height="90" fill={i % 2 ? c.stepA : c.stepB} />
          <rect x={i * 170 - 40} y={H - 90 - i * 70} width={W} height="10" fill={c.stepEdge} />
        </g>
      ))}
      <path d="M 40 560 L 1240 20" stroke={c.rail} strokeWidth="12" strokeLinecap="round" />
      {Array.from({ length: 7 }, (_, i) => <line key={i} x1={100 + i * 180} y1={533 - i * 81} x2={100 + i * 180} y2={650 - i * 81} stroke={c.rail} strokeWidth="6" />)}
      <text x="80" y="90" fontSize="22" fill={c.label} fontFamily="Atkinson Hyperlegible">11:40 · taking the stairs</text>
    </g>
  );
}

export function Scene({ scene, dark = false, children }: { scene: SceneId; dark?: boolean; children?: ReactNode }) {
  return (
    <div className="absolute inset-0">
      {/* Blurred backdrop, covering the whole window */}
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full scale-105 blur-[7px]" aria-hidden>
        <Backdrop scene={scene} dark={dark} />
      </svg>
      {children}
    </div>
  );
}
