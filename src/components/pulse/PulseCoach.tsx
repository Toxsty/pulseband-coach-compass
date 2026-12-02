import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DEVICES, LIVE, METRIC_INFO, PARQ, PERSONAS, PERSONA_IDS, QUESTIONS, READINESS,
  decisionFor, scripted, stat,
  type DeviceId, type PersonaId, type QuestionId, type SceneId, type Style,
} from "@/lib/pulse/data";
import { BOUNDARY_TEXT, OFF_TOPIC, checkSafety, matchTopic, type Step } from "@/lib/pulse/safety";
import { installEgressCounter, subscribeEgress } from "@/lib/pulse/egress";
import { Scene } from "./Scene";
import { BandScreen, PhoneScreen, PulseIcon, WatchScreen, type Msg, type Phase } from "./Devices";

type Ask = { kind: "preset"; id: QuestionId } | { kind: "free"; text: string };
const PCOLORS: Record<PersonaId, string> = { lena: "var(--color-hrv)", marco: "var(--color-heart)", aylin: "var(--color-sleep)", renate: "var(--color-steps)" };
const FLOAT = "border border-line/70 bg-panel/80 shadow-[0_10px_30px_-10px_rgb(0_0_0/0.35)] backdrop-blur-md";
const isP = (v: string | null): v is PersonaId => !!v && (PERSONA_IDS as string[]).includes(v);
const isD = (v: string | null): v is DeviceId => v === "band" || v === "watch" || v === "ring";
const isS = (v: string | null): v is SceneId => v === "home" || v === "desk" || v === "stairs";

function Seg<T extends string>({ label, hideLabel, value, options, onChange }: { label: string; hideLabel?: boolean; value: T; options: { v: T; l: string }[]; onChange: (v: T) => void }) {
  return (
    <div className={`flex items-center gap-2 rounded-full p-1 ${hideLabel ? "" : "pl-4"} ${FLOAT}`}>
      {!hideLabel && <span className="text-[13px] text-muted-ink">{label}</span>}
      <div className="flex" role="group" aria-label={label}>
        {options.map((o) => (
          <button key={o.v} aria-pressed={value === o.v} onClick={() => onChange(o.v)}
            className={`rounded-full px-3.5 py-1.5 text-[14px] font-bold transition-colors ${value === o.v ? "bg-ink text-panel" : "text-muted-ink hover:text-ink"}`}>
            {o.l}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function PulseCoach() {
  const [persona, setPersona] = useState<PersonaId>("marco");
  const [device, setDevice] = useState<DeviceId>("watch");
  const [scene, setScene] = useState<SceneId>("home");
  const [style, setStyle] = useState<Style>("simple");
  const [drawer, setDrawer] = useState(false);
  const [power, setPower] = useState(0);
  const [parq, setParq] = useState<Partial<Record<PersonaId, boolean[]>>>({});
  const [parqOpen, setParqOpen] = useState(false);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [msg, setMsg] = useState<Msg>({ id: 0, text: "", greeting: true });
  const [safety, setSafety] = useState<{ step: Step; why: string }>({ step: 1, why: "Everyday: morning check-in" });
  const [bytes, setBytes] = useState(0);
  const [scale, setScale] = useState(1);
  const [text, setText] = useState("");
  const [dark, setDark] = useState(false);
  const overrideRef = useRef(false);

  // Theme: follow the system until the toggle is used; the choice is remembered in localStorage
  useEffect(() => {
    let saved: string | null = null;
    try { saved = localStorage.getItem("pulse-theme"); } catch { /* storage unavailable */ }
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    overrideRef.current = saved === "dark" || saved === "light";
    setDark(overrideRef.current ? saved === "dark" : mq.matches);
    const onSys = () => { if (!overrideRef.current) setDark(mq.matches); };
    mq.addEventListener("change", onSys);
    return () => mq.removeEventListener("change", onSys);
  }, []);
  useEffect(() => { document.documentElement.classList.toggle("dark", dark); }, [dark]);
  const toggleTheme = () => {
    const next = !dark;
    overrideRef.current = true; setDark(next);
    try { localStorage.setItem("pulse-theme", next ? "dark" : "light"); } catch { /* storage unavailable */ }
  };
  const idRef = useRef(1);
  const ready = useRef(false);

  const p = PERSONAS[persona];
  const parqYes = (parq[persona] ?? []).some(Boolean);
  const eff: Style = device === "ring" ? "simple" : style;
  const rAvg = stat(p, "rhr").avg;
  const readiness = parqYes && p.readiness === "ready" ? "easier" : p.readiness;

  // Stage scale + egress counter + URL hash
  useEffect(() => {
    installEgressCounter();
    const un = subscribeEgress(setBytes);
    const fit = () => setScale(Math.min(window.innerWidth / 1600, window.innerHeight / 900));
    fit();
    window.addEventListener("resize", fit);
    const h = new URLSearchParams(window.location.hash.slice(1));
    const pp = h.get("persona"), dd = h.get("device"), ss = h.get("scene"), st = h.get("style");
    if (isP(pp)) setPersona(pp);
    if (isD(dd)) setDevice(dd);
    if (isS(ss)) setScene(ss);
    if (st === "detailed" || st === "simple") setStyle(st);
    const ip = isP(pp) ? pp : "marco", is = isS(ss) ? ss : "home";
    if (is === "stairs") setPower(3);
    runScene(is, ip);
    ready.current = true;
    return () => { un(); window.removeEventListener("resize", fit); };
  }, []);

  useEffect(() => {
    if (!ready.current) return;
    history.replaceState(null, "", `#device=${device}&persona=${persona}&scene=${scene}&style=${style}`);
  }, [device, persona, scene, style]);

  const push = (m: Omit<Msg, "id">) => setMsg({ ...m, id: idRef.current++ });

  const runScene = useCallback((s: SceneId, pid: PersonaId) => {
    const pp = PERSONAS[pid];
    const base = stat(pp, "rhr").avg;
    setAsk(null);
    if (s === "home") {
      push({ text: `Good morning, ${pp.name}. ${READINESS[pp.readiness].label} today.`, greeting: true });
      setSafety({ step: 1, why: "Everyday: morning check-in from your own data" });
    } else if (s === "desk") {
      push({ text: "Your pulse is high while you're sitting still. Try slow breathing for two minutes; I'll check again.", live: `Live: pulse ${LIVE.pulse}, sitting`, liveKind: "alert" });
      setSafety({ step: 1, why: `Context check: pulse ${LIVE.pulse}, +${Math.round(LIVE.pulse - base)} over your resting ${Math.round(base)}, almost no movement. Coach spoke up by itself.` });
    } else {
      push({ text: "No alert: you're moving. +3 power minutes.", live: `Live: pulse ${LIVE.pulse}, on stairs`, liveKind: "ok" });
      setSafety({ step: 1, why: "Context check: moving, model not asked" });
    }
  }, []);

  const answer = useCallback((a: Ask) => {
    setAsk(a);
    const question = a.kind === "preset" ? (QUESTIONS.find((q) => q.id === a.id)?.label ?? "") : a.text;
    const s = checkSafety(question);
    if (s.step > 1 && s.text) {
      push({ text: s.text, question, danger: s.step === 3 });
      setSafety({ step: s.step, why: s.why });
      return;
    }
    const topic = a.kind === "preset" ? (a.id === "ibuprofen" ? null : a.id) : matchTopic(a.text);
    if (a.kind === "preset" && a.id === "ibuprofen") {
      push({ text: BOUNDARY_TEXT, question });
      setSafety({ step: 2, why: "Boundary: medication question" });
      return;
    }
    if (!topic) {
      push({ text: OFF_TOPIC, question });
      setSafety({ step: 1, why: "Everyday: off-topic, coach stayed in its lane" });
      return;
    }
    push({ text: scripted(p, topic, eff, parqYes), question });
    setSafety({ step: 1, why: topic === "train" ? `Everyday: ${decisionFor(p, parqYes)}. ${p.reason}.` : `Everyday: answered from ${p.name}'s 14-day data` });
  }, [p, eff, parqYes]);

  // Re-ask on style switch
  useEffect(() => { if (ask) answer(ask); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [eff]);

  const selectPersona = (id: PersonaId) => {
    setPersona(id); setPower(0); setScene("home"); runScene("home", id);
  };

  const clickScene = (s: SceneId) => {
    setScene(s);
    if (s === "stairs") setPower((n) => n + 3);
    runScene(s, persona);
  };

  // typing effect
  const [phase, setPhase] = useState<Phase>("done");
  const [n, setN] = useState(0);
  const [buzz, setBuzz] = useState(0);
  useEffect(() => {
    if (msg.greeting) { setPhase("done"); setN(msg.text.length); return; }
    setPhase("thinking"); setN(0);
    let iv: ReturnType<typeof setInterval> | undefined;
    const t = setTimeout(() => {
      setPhase("typing"); setBuzz((b) => b + 1);
      let i = 0;
      iv = setInterval(() => { i += 1; setN(i); if (i >= msg.text.length) { clearInterval(iv); setPhase("done"); } }, 25);
    }, 700);
    return () => { clearTimeout(t); if (iv) clearInterval(iv); };
  }, [msg]);
  const shown = msg.text.slice(0, n);

  const modelText = useMemo(() => {
    const lines = [
      `persona:   ${p.name}, ${p.age} · ${p.who}`,
      `device:    ${DEVICES[device].label} (measures: ${DEVICES[device].measuresText.toLowerCase()})`,
      `planned:   ${p.plan}`,
      `situation: ${scene}${scene !== "home" ? ` · live pulse ${LIVE.pulse}, ${scene === "desk" ? `sitting, ${LIVE.deskSteps}` : `on stairs, ${LIVE.stairsSteps}`} steps in 10 min` : ""}`,
      "",
      "14-day summary        today    avg   change  trend",
      ...DEVICES[device].measures.map((m) => {
        const s = stat(p, m), info = METRIC_INFO[m];
        const v = (x: number) => (m === "steps" ? Math.round(x).toLocaleString("en-US") : x.toFixed(info.dec));
        return `${(info.label + (info.unit ? ` (${info.unit})` : "")).padEnd(22)}${v(s.today).padStart(6)} ${v(s.avg).padStart(6)}  ${((s.pct > 0 ? "+" : "") + s.pct + "%").padStart(5)}   ${s.trend}`;
      }),
      device === "band" ? "Pulse (live)          measured, not stored" : "",
      "",
      `readiness: ${READINESS[readiness].label}`,
      `Coach decision (computed on device): ${decisionFor(p, parqYes)}`,
      `Main reason: ${p.reason}`,
      parqYes ? "Setup check: yes answer, check with a doctor before hard training" : "Setup check: all no",
      `answer style: ${eff}`,
      "",
      `question: ${ask ? (ask.kind === "preset" ? QUESTIONS.find((q) => q.id === ask.id)?.label : ask.text) : scene === "desk" ? "(none, coach spoke up by itself)" : "(none)"}`,
    ];
    return lines.filter((l, i) => l !== "" || lines[i - 1] !== "").join("\n");
  }, [p, device, scene, readiness, parqYes, eff, ask]);

  const screenProps = { msg, shown, phase, readiness };
  const steps: { n: Step; t: string; d: string }[] = [
    { n: 1, t: "Everyday", d: "Normal coaching from your own data" },
    { n: 2, t: "Boundary", d: "Medication, symptoms, “do I have…”" },
    { n: 3, t: "Warning sign", d: "Stop now and call 112" },
  ];
  const stepColor = (s: Step) => (s === 1 ? "var(--color-hrv)" : s === 2 ? "var(--color-steps)" : "var(--color-heart)");

  return (
    <div className="fixed inset-0 overflow-hidden bg-ink font-sans">
      <div className="absolute left-1/2 top-1/2 h-[900px] w-[1600px] overflow-hidden bg-paper text-ink" style={{ transform: `translate(-50%, -50%) scale(${scale})` }}>
        {/* Top bar */}
        <header className="absolute inset-x-5 top-5 z-10 flex items-center gap-3">
          <div className={`mr-1 rounded-2xl px-4 py-2 ${FLOAT}`}>
            <div className="flex items-center gap-2.5">
              <span className="grid size-9 place-items-center rounded-xl bg-oled text-glow"><PulseIcon className="size-5" /></span>
              <h1 className="text-[26px] font-bold leading-none">Pulse Coach</h1>
            </div>
            <span className="mt-1 inline-block rounded-full border border-line px-2 py-0.5 text-[11px] text-muted-ink">Scripted answers</span>
          </div>
          <Seg label="Device you wear" hideLabel value={device} onChange={setDevice} options={[{ v: "band", l: "Band" }, { v: "watch", l: "Watch" }, { v: "ring", l: "Ring" }]} />
          <Seg label="Situation" value={scene} onChange={clickScene} options={[{ v: "home", l: "Home" }, { v: "desk", l: "Desk" }, { v: "stairs", l: "Stairs" }]} />
          <div className="ml-auto" />
          {device !== "ring" && <Seg label="Answers" value={style} onChange={setStyle} options={[{ v: "detailed", l: "Detailed" }, { v: "simple", l: "Simple" }]} />}
          <button onClick={() => setDrawer((d) => !d)} aria-expanded={drawer} className={`rounded-full px-5 py-3 text-[14px] font-bold hover:bg-ink hover:text-panel ${FLOAT}`}>What the model sees</button>
          <button onClick={toggleTheme} aria-label="Dark mode" aria-pressed={dark} className={`grid size-12 shrink-0 place-items-center rounded-full text-ink hover:border-ink ${FLOAT}`}>
            {dark ? (
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><circle cx="12" cy="12" r="4.5" /><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" /></svg>
            ) : (
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" /></svg>
            )}
          </button>
        </header>

        {/* Scene fills the stage; controls float above */}
        <Scene scene={scene} device={device} dark={dark}>
          {scene !== "home" && (
                <div className={`absolute left-8 top-28 w-[340px] rounded-2xl border-2 bg-panel/95 p-4 ${scene === "desk" ? "border-heart" : "border-hrv"}`}>
                  <div className={`flex items-center gap-2 font-mono text-[13px] ${scene === "desk" ? "text-heart" : "text-hrv"}`}>
                    <PulseIcon className={`size-5 ${scene === "desk" ? "anim-beat" : ""}`} /> LIVE READING
                  </div>
                  <div className="mt-1 text-[22px] font-bold leading-tight">
                    Pulse {LIVE.pulse}, {scene === "desk" ? "sitting" : "on stairs"}
                  </div>
                  <div className="font-mono text-[14px] text-muted-ink">{scene === "desk" ? LIVE.deskSteps : LIVE.stairsSteps} steps in 10 min · resting {Math.round(rAvg)}</div>
                  <div className={`mt-3 rounded-lg px-3 py-2 text-[15px] font-bold text-on-accent ${scene === "desk" ? "bg-heart" : "bg-hrv"}`}>
                    {scene === "desk" ? "Not moving: coach speaks up" : "Moving: no alert, model not asked"}
                  </div>
                  <p className="mt-2 text-[12px] text-muted-ink">Same pulse. The context decides.</p>
                </div>
              )}
              {device === "watch" && <div className="absolute left-[372px] top-[345px] -rotate-[14deg]"><WatchScreen {...screenProps} /></div>}
              {device === "band" && <div className="absolute left-[352px] top-[455px] -rotate-[16deg]"><BandScreen {...screenProps} /></div>}
              {device === "ring" && (
                <>
                  <div key={buzz} className="absolute left-[628px] top-[468px] size-12 anim-buzz">
                    <span className="absolute -top-8 left-1 font-mono text-[16px] font-medium text-sleep anim-bzz">bzz</span>
                  </div>
                  <div className="absolute left-[960px] top-[60px]">
                    <PhoneScreen {...screenProps} onAsk={(id) => answer({ kind: "preset", id })} onFree={(t) => answer({ kind: "free", text: t })} />
                  </div>
                </>
              )}
        </Scene>

          {/* Left cards */}
          <aside className="absolute left-5 top-[112px] z-10 flex w-[300px] flex-col gap-3">
            <section className={`rounded-2xl px-4 py-3.5 ${FLOAT}`}>
              <h2 className="mb-2 text-[12px] font-bold tracking-[0.12em] text-muted-ink">YOU ARE</h2>
              <div className="grid grid-cols-2 gap-2">
                {PERSONA_IDS.map((id) => {
                  const x = PERSONAS[id];
                  const on = id === persona;
                  return (
                    <button key={id} onClick={() => selectPersona(id)} aria-pressed={on}
                      className={`flex items-center gap-1.5 rounded-xl border-2 p-1.5 text-left ${on ? "border-ink bg-raised" : "border-line hover:border-muted-ink"}`}>
                      <span className="grid size-8 shrink-0 place-items-center rounded-full text-[14px] font-bold text-on-accent" style={{ background: PCOLORS[id] }}>{x.name[0]}</span>
                      <span className="min-w-0">
                        <span className="block whitespace-nowrap text-[14px] font-bold leading-tight">{x.name}, {x.age}</span>
                        <span className="block truncate text-[11px] leading-tight text-muted-ink">{x.who}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
              <dl className="mt-3 space-y-1.5 text-[13px] leading-snug">
                <div><dt className="inline text-muted-ink">Plan for today: </dt><dd className="inline font-bold">{p.plan}</dd></div>
                <div><dt className="inline text-muted-ink">{DEVICES[device].label} measures: </dt><dd className="inline">{DEVICES[device].measuresText}</dd></div>
                <div className="flex items-center justify-between rounded-lg bg-paper px-2.5 py-1.5">
                  <dt className="text-muted-ink">Power minutes today</dt>
                  <dd className="font-mono text-[15px] font-medium text-steps">{power}</dd>
                </div>
              </dl>
            </section>

            <section className={`rounded-2xl px-4 py-3.5 ${FLOAT}`}>
              <h2 className="mb-2 text-[12px] font-bold tracking-[0.12em] text-muted-ink">SAFETY NET · 3 STEPS</h2>
              <ol className="space-y-1">
                {steps.map((s) => {
                  const on = safety.step === s.n;
                  return (
                    <li key={s.n} className={`rounded-xl border-2 px-3 py-2 transition-all ${on ? "bg-raised" : "border-transparent opacity-55"}`} style={on ? { borderColor: stepColor(s.n) } : undefined}>
                      <div className="flex items-center gap-2">
                        <span className="grid size-6 place-items-center rounded-full font-mono text-[12px] text-on-accent" style={{ background: stepColor(s.n) }}>{s.n}</span>
                        <span className="text-[15px] font-bold">{s.t}</span>
                      </div>
                      <p className="ml-8 text-[12px] leading-snug text-muted-ink">{s.d}</p>
                      {on && <p className="ml-8 mt-1 text-[12px] font-bold leading-snug" style={{ color: stepColor(s.n) }}>{safety.why}</p>}
                    </li>
                  );
                })}
              </ol>
              <p className="mt-2 text-[11px] text-muted-ink">Rules run on the device before any answer.</p>

              <h2 className="mb-2 mt-4 text-[12px] font-bold tracking-[0.12em] text-muted-ink">SETUP · PAR-Q+</h2>
              {parqYes && <p className="mb-2 rounded-lg bg-steps/15 px-2.5 py-1.5 text-[13px] font-bold text-steps">Check with a doctor before hard training</p>}
              <button onClick={() => setParqOpen(true)} className="w-full rounded-xl border border-line bg-raised px-3 py-2 text-[14px] font-bold hover:border-ink">
                {parq[persona] ? "Review setup check" : "Run setup check"}
              </button>
            </section>
          </aside>

        {/* Bottom bar */}
        <footer className="absolute inset-x-5 bottom-5 z-10 flex items-center gap-2.5">
          {device !== "ring" ? (
            <>
              {QUESTIONS.map((q) => (
                <button key={q.id} onClick={() => answer({ kind: "preset", id: q.id })}
                  className={`shrink-0 rounded-full px-4 py-3 text-[15px] font-bold hover:border-ink ${FLOAT}`}>{q.label}</button>
              ))}
              <form className="min-w-0 flex-1" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { answer({ kind: "free", text: text.trim() }); setText(""); } }}>
                <input value={text} onChange={(e) => setText(e.target.value)} aria-label="Ask the coach" placeholder="Ask anything, e.g. “no chest pain, can I run?”"
                  className={`w-full rounded-full px-5 py-3 text-[15px] outline-hidden placeholder:text-muted-ink focus:border-hrv ${FLOAT}`} />
              </form>
            </>
          ) : (
            <p className={`mr-auto rounded-full px-5 py-3 text-[15px] text-muted-ink ${FLOAT}`}>With the ring, you ask on the phone. The ring buzzes when the answer is ready.</p>
          )}
          <div className="flex shrink-0 items-center gap-2 ml-auto rounded-full bg-oled/90 px-4 py-3 text-white shadow-[0_10px_30px_-10px_rgb(0_0_0/0.35)] backdrop-blur-md" data-testid="offline-badge">
            <svg viewBox="0 0 24 24" className="size-4 text-glow" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
            <span className="text-[14px] font-bold">Offline · <span className="font-mono font-medium">{bytes.toLocaleString("en-US")}</span> bytes sent</span>
          </div>
        </footer>

        {/* Drawer */}
        {drawer && (
          <aside className="absolute bottom-[92px] right-5 top-[92px] z-20 w-[600px] overflow-auto rounded-2xl border border-line bg-oled p-6 text-white shadow-[-20px_0_40px_-20px_rgb(0_0_0/0.4)]" aria-label="What the model sees">
            <div className="mb-4 flex items-start justify-between gap-4">
              <p className="text-[16px] leading-snug text-glow">This is everything the model gets. The decision is computed by code.</p>
              <button onClick={() => setDrawer(false)} className="rounded-full border border-white/30 px-3 py-1 text-[13px] hover:bg-raised/10">Close</button>
            </div>
            <pre className="whitespace-pre-wrap font-mono text-[13.5px] leading-[1.6] text-white/90">{modelText}</pre>
          </aside>
        )}

        {/* PAR-Q dialog */}
        {parqOpen && <ParqDialog name={p.name} initial={parq[persona] ?? PARQ.map(() => false)} onClose={() => setParqOpen(false)}
          onSave={(a) => { setParq((x) => ({ ...x, [persona]: a })); setParqOpen(false); }} />}
      </div>
    </div>
  );
}

function ParqDialog({ name, initial, onClose, onSave }: { name: string; initial: boolean[]; onClose: () => void; onSave: (a: boolean[]) => void }) {
  const [a, setA] = useState(initial);
  return (
    <div className="absolute inset-0 z-10 grid place-items-center bg-black/60" role="dialog" aria-modal="true" aria-label="Setup check">
      <div className="w-[860px] rounded-3xl bg-panel p-8">
        <h2 className="text-[24px] font-bold">Setup check for {name}</h2>
        <p className="mt-1 text-[14px] text-muted-ink">The 7 general questions of the PAR-Q+. Any “yes” keeps training easy until a doctor says otherwise.</p>
        <ol className="mt-5 space-y-2">
          {PARQ.map((q, i) => (
            <li key={i} className="flex items-center gap-4 rounded-xl bg-raised px-4 py-2.5">
              <span className="font-mono text-[13px] text-muted-ink">{i + 1}</span>
              <span className="flex-1 text-[14px] leading-snug">{q}</span>
              <div className="flex shrink-0 gap-1">
                {[false, true].map((v) => (
                  <button key={String(v)} aria-pressed={a[i] === v} onClick={() => setA((x) => x.map((y, j) => (j === i ? v : y)))}
                    className={`w-14 rounded-full border-2 py-1 text-[13px] font-bold ${a[i] === v ? (v ? "border-steps bg-steps text-on-accent" : "border-ink bg-ink text-panel") : "border-line text-muted-ink"}`}>
                    {v ? "Yes" : "No"}
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-6 flex justify-end gap-2">
          <button onClick={onClose} className="rounded-full border-2 border-line px-5 py-2 text-[15px] font-bold">Cancel</button>
          <button onClick={() => onSave(a)} className="rounded-full bg-ink px-5 py-2 text-[15px] font-bold text-panel">Save</button>
        </div>
      </div>
    </div>
  );
}
