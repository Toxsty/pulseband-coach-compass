import { useEffect, useRef, useState, type ReactNode } from "react";
import { READINESS, QUESTIONS, type QuestionId, type Readiness } from "@/lib/pulse/data";

export interface Msg {
  id: number;
  text: string;
  question?: string;
  live?: string;
  liveKind?: "alert" | "ok";
  danger?: boolean;
  greeting?: boolean;
  /** Ask the real model (when connected); text is the scripted fallback. */
  ai?: boolean;
  /** Boundary question: the model reads it, but only a reply with 112 is shown; otherwise text (the fixed answer). */
  boundary?: boolean;
}
export type Phase = "thinking" | "typing" | "done";

export interface ScreenProps {
  msg: Msg;
  shown: string;
  phase: Phase;
  readiness: Readiness;
  /** Live transcript while the user types or speaks to the device; null when not listening. */
  listening?: string | null;
}

/** "Listening…" with a waveform and the words so far, shown on the device instead of the answer. */
function Listening({ transcript, size }: { transcript: string; size: "band" | "watch" | "phone" }) {
  const s = {
    band: { bars: "h-8 gap-1", bar: "w-1", label: "text-[12px]", text: "text-[12px]" },
    watch: { bars: "h-12 gap-1.5", bar: "w-1.5", label: "text-[17px]", text: "text-[18px]" },
    phone: { bars: "h-10 gap-1.5", bar: "w-1.5", label: "text-[15px]", text: "text-[16px]" },
  }[size];
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2.5 text-center" aria-live="polite">
      <div className={`flex items-center ${s.bars}`} aria-hidden>
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i} className={`anim-voice rounded-full bg-glow ${s.bar}`} style={{ animationDelay: `${i * 0.12}s` }} />
        ))}
      </div>
      <p className={`${s.label} font-bold text-white/80`}>Listening…</p>
      {transcript.trim() && <p className={`max-w-[92%] ${s.text} leading-snug text-white`}>{transcript}</p>}
    </div>
  );
}

/** Microphone icon for the input fields. */
export function MicIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} aria-hidden>
      <rect x="5.5" y="1.5" width="5" height="8.5" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M3 7.5a5 5 0 0 0 10 0M8 12.5v2" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function PulseIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M2 12h4l2.5-6 4 12 3-8 1.5 2H22" />
    </svg>
  );
}

function Dots() {
  return (
    <span className="inline-flex gap-1.5" aria-label="Thinking">
      {[0, 1, 2].map((i) => (
        <span key={i} className="size-2 rounded-full bg-current" style={{ animation: `dot-blink 1s ${i * 0.15}s infinite` }} />
      ))}
    </span>
  );
}

function Body({ msg, shown, phase, size }: { msg: Msg; shown: string; phase: Phase; size: "xs" | "sm" | "md" | "wsm" | "wmd" }) {
  if (phase === "thinking") return <div className="py-1 text-glow"><Dots /></div>;
  return (
    <p className={`${size === "wmd" ? "text-[22px] leading-[1.32]" : size === "wsm" ? "text-[16.5px] leading-[1.3]" : size === "md" ? "text-[19px] leading-[1.35]" : size === "sm" ? "text-[14px] leading-[1.3]" : "text-[13px] leading-[1.3]"} ${msg.danger ? "font-bold text-alert" : "text-white/95"}`}>
      {shown}
      {phase === "typing" && <span className="ml-0.5 inline-block w-[2px] bg-glow align-middle" style={{ height: "1em", animation: "caret 0.8s steps(1) infinite" }} />}
    </p>
  );
}

function LiveLine({ msg, size }: { msg: Msg; size: "sm" | "md" }) {
  if (!msg.live) return null;
  const alert = msg.liveKind === "alert";
  return (
    <div className={`mb-1.5 flex items-center gap-1.5 font-mono ${size === "md" ? "text-[13px]" : "text-[11px]"} ${alert ? "text-alert" : "text-glow"}`}>
      <PulseIcon className={`size-4 ${alert ? "anim-beat" : ""}`} />
      {msg.live}
    </div>
  );
}

export function WatchScreen({ msg, shown, phase, readiness, listening = null }: ScreenProps) {
  const r = READINESS[readiness];
  return (
    <div className={`relative flex h-[330px] w-[290px] flex-col rounded-[64px] border-[10px] border-[#2a3236] bg-oled px-6 pb-6 pt-5 text-white ${msg.danger ? "anim-danger" : "shadow-[0_18px_40px_-12px_rgb(0_0_0/0.5)]"}`}>
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2 text-[16.5px] font-bold" style={{ color: r.color }}>
          <span className="size-2.5 rounded-full" style={{ background: r.color, boxShadow: `0 0 8px ${r.color}` }} />
          {r.label}
        </span>
        <span className="font-mono text-[16.5px] text-white/70">{msg.greeting ? "07:12" : "07:14"}</span>
      </div>
      {listening !== null ? (
        <div className="mt-2 min-h-0 flex-1"><Listening transcript={listening} size="watch" /></div>
      ) : (
        <>
          {msg.question && (
            <div className="mt-3 self-end rounded-2xl rounded-br-sm bg-white/12 px-3 py-1.5 text-[15.5px] text-white/85">{msg.question}</div>
          )}
          <div className="mt-3 flex min-h-0 flex-1 flex-col">
            <Ticker dep={shown.length} phase={phase}>
              <LiveLine msg={msg} size="md" />
              <Body msg={msg} shown={shown} phase={phase} size={msg.question || msg.live ? "wsm" : "wmd"} />
            </Ticker>
          </div>
        </>
      )}
    </div>
  );
}

/** Scrolls long text inside a fixed screen: follows the typing, then loops slowly like a ticker. */
function Ticker({ children, dep, phase }: { children: ReactNode; dep: number; phase: Phase }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (phase !== "done") { el.scrollTop = el.scrollHeight; return; }
    const max = el.scrollHeight - el.clientHeight;
    if (max <= 0) { el.scrollTop = 0; return; }
    const speed = 16, pause = 1800, travel = (max / speed) * 1000, cycle = pause * 2 + travel;
    const start = performance.now();
    let raf = 0;
    const loop = (now: number) => {
      const t = (now - start) % cycle;
      el.scrollTop = t < pause ? 0 : t < pause + travel ? ((t - pause) / 1000) * speed : max;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [dep, phase]);
  return <div ref={ref} className="min-h-0 flex-1 overflow-hidden">{children}</div>;
}

/** Portrait band display (about 1:2.5); fixed size, text scrolls inside. */
export function BandScreen({ msg, shown, phase, readiness, listening = null }: ScreenProps) {
  const r = READINESS[readiness];
  return (
    <div className={`flex h-[300px] w-[118px] flex-col overflow-hidden rounded-full bg-oled px-3 pb-10 pt-9 text-white ${msg.danger ? "anim-danger" : ""}`}>
      <div className="mb-1.5 flex items-center justify-center gap-1.5 text-center text-[11px] font-bold leading-tight" style={{ color: r.color }}>
        <span className="size-2 shrink-0 rounded-full" style={{ background: r.color }} />
        {r.label}
      </div>
      {listening !== null ? (
        <div className="min-h-0 flex-1"><Listening transcript={listening} size="band" /></div>
      ) : (
        <Ticker dep={shown.length} phase={phase}>
          {msg.question && <p className="mb-1.5 text-[11px] leading-snug text-white/55">“{msg.question}”</p>}
          <LiveLine msg={msg} size="sm" />
          <Body msg={msg} shown={shown} phase={phase} size="xs" />
        </Ticker>
      )}
    </div>
  );
}

export function BandBody(props: ScreenProps) {
  return (
    <div className="rounded-full p-2 shadow-[0_14px_30px_-10px_rgb(0_0_0/0.55)]" style={{ background: "linear-gradient(90deg,#161b1e,#3d474c 50%,#161b1e)" }}>
      <BandScreen {...props} />
    </div>
  );
}

export function WatchCase(props: ScreenProps) {
  return (
    <div className="relative rounded-[62px] p-[9px] shadow-[0_22px_40px_-12px_rgb(0_0_0/0.55)]" style={{ background: "linear-gradient(145deg,#f1f3f4 0%,#9aa4a9 22%,#59636a 50%,#cbd2d5 76%,#6b757a 100%)" }}>
      <div style={{ zoom: 0.88 }}><WatchScreen {...props} /></div>
      <div className="pointer-events-none absolute inset-[9px] rounded-[56px]" style={{ background: "linear-gradient(125deg, rgb(255 255 255 / 0.17) 0%, rgb(255 255 255 / 0.05) 28%, transparent 44%)" }} />
      <div className="absolute -right-[15px] top-[25%] h-[58px] w-[17px] rounded-[6px] shadow-sm" style={{ background: "repeating-linear-gradient(0deg,#8b959a 0 3px,#dde2e4 3px 5px)" }} />
      <div className="absolute -right-[8px] top-[55%] h-[66px] w-[9px] rounded-[5px]" style={{ background: "linear-gradient(90deg,#6b757a,#cfd5d8)" }} />
    </div>
  );
}

export function PhoneScreen({ msg, shown, phase, readiness, onAsk, onFree }: ScreenProps & { onAsk: (q: QuestionId) => void; onFree: (t: string) => void }) {
  const r = READINESS[readiness];
  const [text, setText] = useState("");
  const [listening, setListening] = useState<string | null>(null);
  return (
    <div className={`flex h-[530px] w-[300px] flex-col rounded-[44px] border-[10px] border-[#20272b] bg-panel p-4 ${msg.danger ? "anim-danger" : "shadow-[0_24px_50px_-16px_rgb(0_0_0/0.45)]"}`}>
      <div className="mx-auto mb-3 h-1.5 w-16 rounded-full bg-line" />
      <div className="flex items-center justify-between">
        <span className="text-[15px] font-bold text-ink">Pulse Coach</span>
        <span className="flex items-center gap-1.5 rounded-full bg-oled px-2.5 py-1 text-[11px] font-bold" style={{ color: r.color }}>
          <span className="size-2 rounded-full" style={{ background: r.color }} />
          {r.label}
        </span>
      </div>
      <div className="mt-3 flex min-h-0 flex-1 flex-col gap-2 overflow-hidden">
        {listening !== null ? (
          <div className="flex-1 rounded-2xl bg-oled px-3.5 py-3"><Listening transcript={listening} size="phone" /></div>
        ) : (
          <>
            {msg.question && <div className="self-end rounded-2xl rounded-br-sm bg-sleep px-3 py-2 text-[14px] text-on-accent">{msg.question}</div>}
            <div className={`rounded-2xl rounded-bl-sm px-3.5 py-3 ${msg.danger ? "bg-[#3a1018]" : "bg-oled"}`}>
              <LiveLine msg={msg} size="sm" />
              <Body msg={msg} shown={shown} phase={phase} size="md" />
            </div>
          </>
        )}
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        {QUESTIONS.map((q) => (
          <button key={q.id} onClick={() => onAsk(q.id)} className="rounded-xl border border-line bg-raised px-2 py-2 text-[12px] font-bold leading-tight text-ink hover:border-hrv">
            {q.label}
          </button>
        ))}
      </div>
      <form className="relative mt-1.5" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { setListening(null); onFree(text.trim()); setText(""); } }}>
        <MicIcon className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-ink" />
        <input value={text} placeholder="Ask anything…" aria-label="Ask the coach on the phone"
          onChange={(e) => { setText(e.target.value); setListening(e.target.value); }}
          onFocus={() => setListening(text)}
          onBlur={() => { if (!text.trim()) setListening(null); }}
          onKeyDown={(e) => { if (e.key === "Escape") { setText(""); setListening(null); e.currentTarget.blur(); } }}
          className="w-full rounded-xl border border-line bg-raised py-2 pl-8 pr-3 text-[13px] text-ink outline-hidden focus:border-hrv" />
      </form>
    </div>
  );
}

export function Frame({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
