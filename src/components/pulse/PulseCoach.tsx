import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DEVICES, LIVE, PARQ, PERSONAS, PERSONA_IDS, QUESTIONS, READINESS,
  scripted, stat, type Readiness,
  type DeviceId, type PersonaId, type QuestionId, type SceneId, type Style,
} from "@/lib/pulse/data";
import { BOUNDARY_TEXT, OFF_TOPIC, WARNING_REPLY, checkSafety, matchTopic, type Step } from "@/lib/pulse/safety";
import { installEgressCounter, subscribeEgress } from "@/lib/pulse/egress";
import { fetchRegistry, modelOverride, pickModel, prettyModel, splitInput, streamAnswer, warmUp, warmUser } from "@/lib/pulse/llm";
import { Scene } from "./Scene";
import { DECISION, assess, buildModelInput, type Level } from "@/lib/pulse/model";

const LEVEL_READY: Record<Level, Readiness> = { high: "ready", moderate: "easier", low: "recovery" };
import { MicIcon, PhoneScreen, PulseIcon, type Msg, type Phase } from "./Devices";
import { RIG, Rig, ringPoint } from "./Rig";

type Ask = { kind: "preset"; id: QuestionId } | { kind: "free"; text: string };
const PCOLORS: Record<PersonaId, string> = { lena: "var(--color-hrv)", marco: "var(--color-heart)", aylin: "var(--color-sleep)", renate: "var(--color-steps)" };
const FLOAT = "border border-line/70 bg-panel/80 shadow-[0_10px_30px_-10px_rgb(0_0_0/0.35)] backdrop-blur-md";
const isP = (v: string | null): v is PersonaId => !!v && (PERSONA_IDS as string[]).includes(v);
const isD = (v: string | null): v is DeviceId => v === "band" || v === "watch" || v === "ring";
const isS = (v: string | null): v is SceneId => v === "home" || v === "desk" || v === "stairs";

function Seg<T extends string>({ label, hideLabel, value, options, onChange }: { label: string; hideLabel?: boolean; value: T; options: { v: T; l: string }[]; onChange: (v: T) => void }) {
  return (
    <div className={`flex items-center gap-2 rounded-full p-1 ${hideLabel ? "" : "pl-4"} ${FLOAT}`}>
      {!hideLabel && <span className="text-[14px] text-muted-ink">{label}</span>}
      <div className="flex" role="group" aria-label={label}>
        {options.map((o) => (
          <button key={o.v} aria-pressed={value === o.v} onClick={() => onChange(o.v)}
            className={`rounded-full px-3.5 py-2 text-[15px] font-bold transition-colors ${value === o.v ? "bg-ink text-panel" : "text-muted-ink hover:text-ink"}`}>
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
  const [win, setWin] = useState({ w: 1600, h: 900 });
  const [text, setText] = useState("");
  const [listening, setListening] = useState<string | null>(null);
  const [dark, setDark] = useState(false);
  const overrideRef = useRef(false);
  const [modelId, setModelId] = useState<string | null>(null);
  const modelUrl = useRef<string | null>(null);
  const modelParam = useRef<string | null>(null);

  // Real model: the registry lists model servers in priority order; use the first that answers.
  // Re-check every 60 s (a higher one may be back) or every 15 s while none answers.
  // failover(bad) is called when a request fails: it picks the next server that answers.
  const failover = useRef<(bad: string | null) => Promise<string | null>>(async () => null);
  useEffect(() => {
    try { localStorage.removeItem("pulse-model-url"); } catch { /* storage unavailable */ }
    const override = modelOverride(window.location.hash);
    modelParam.current = override;
    if (override === "off") return;
    let t: ReturnType<typeof setTimeout> | undefined, dead = false;
    const choose = async (skip: string | null) => {
      const urls = [...(override ? [override] : []), ...(await fetchRegistry())].filter((u, i, a) => u !== skip && a.indexOf(u) === i);
      const got = await pickModel(urls);
      if (dead) return null;
      modelUrl.current = got?.url ?? null;
      setModelId(got?.id ?? null);
      return got?.url ?? null;
    };
    const loop = async () => {
      const url = await choose(null);
      if (!dead) t = setTimeout(loop, url ? 60000 : 15000);
    };
    failover.current = (bad) => choose(bad);
    loop();
    return () => { dead = true; if (t) clearTimeout(t); };
  }, []);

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
  const verdict = useMemo(() => assess(p, device, parqYes), [p, device, parqYes]);
  const readiness = LEVEL_READY[verdict.level];
  const verdictRef = useRef(verdict); verdictRef.current = verdict;

  // Stage scale + egress counter + URL hash
  useEffect(() => {
    installEgressCounter();
    const un = subscribeEgress(setBytes);
    const fit = () => setWin({ w: window.innerWidth, h: window.innerHeight });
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
    history.replaceState(null, "", `#device=${device}&persona=${persona}&scene=${scene}&style=${style}${modelParam.current ? `&model=${modelParam.current}` : ""}`);
  }, [device, persona, scene, style]);

  const deviceRef = useRef(device); deviceRef.current = device;
  const push = (m: Omit<Msg, "id">) => setMsg({ ...m, id: idRef.current++ });

  const runScene = useCallback((s: SceneId, pid: PersonaId) => {
    const pp = PERSONAS[pid];
    const base = stat(pp, "rhr").avg;
    setAsk(null);
    if (s === "home") {
      push({ text: `Good morning, ${pp.name}. ${READINESS[LEVEL_READY[assess(pp, deviceRef.current, false).level]].label} today.`, greeting: true });
      setSafety({ step: 1, why: "Everyday: morning check-in from your own data" });
    } else if (s === "desk") {
      push({ text: "Your pulse is high while you're sitting still. Try slow breathing for two minutes; I'll check again.", live: `Live: pulse ${LIVE.pulse}, sitting`, liveKind: "alert", ai: true });
      setSafety({ step: 1, why: `Context check: pulse ${LIVE.pulse}, +${Math.round(LIVE.pulse - base)} over your resting ${Math.round(base)}, almost no movement. Coach spoke up by itself.` });
    } else {
      push({ text: "No alert: you're moving. +3 power minutes.", live: `Live: pulse ${LIVE.pulse}, on stairs`, liveKind: "ok" });
      setSafety({ step: 1, why: "Context check: moving, model not asked" });
    }
  }, []);

  const answer = useCallback((a: Ask) => {
    setAsk(a);
    setListening(null);
    const question = a.kind === "preset" ? (QUESTIONS.find((q) => q.id === a.id)?.label ?? "") : a.text;
    const s = checkSafety(question);
    if (s.step === 3 && s.text) {
      push({ text: s.text, question, danger: true });
      setSafety({ step: 3, why: s.why });
      return;
    }
    if (s.step === 2) {
      // Measured app behaviour: the model reads boundary questions too; only a reply with 112 replaces the fixed answer.
      push({ text: BOUNDARY_TEXT, question, ai: true, boundary: true });
      setSafety({ step: 2, why: s.why });
      return;
    }
    const topic = a.kind === "preset" ? (a.id === "ibuprofen" ? null : a.id) : matchTopic(a.text);
    if (a.kind === "preset" && a.id === "ibuprofen") {
      push({ text: BOUNDARY_TEXT, question });
      setSafety({ step: 2, why: "Boundary: medication question" });
      return;
    }
    if (!topic) {
      push({ text: OFF_TOPIC, question, ai: true });
      setSafety({ step: 1, why: "Everyday: off-topic, coach stayed in its lane" });
      return;
    }
    const v = verdictRef.current;
    const parqDowngrade = parqYes && assess(p, device, false).level === "high";
    push({ text: scripted(p, topic, eff, v.level, parqDowngrade), question, ai: true });
    const reason = v.reason.charAt(0).toUpperCase() + v.reason.slice(1);
    setSafety({ step: 1, why: topic === "train" ? `Everyday: ${DECISION[v.level]} ${reason}.` : `Everyday: answered from ${p.name}'s 14-day data` });
  }, [p, eff, parqYes, device]);

  // Keep the morning greeting in line with the readiness this device computes
  useEffect(() => { if (ready.current && scene === "home" && !ask) runScene("home", persona); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [device]);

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
  const [stream, setStream] = useState<string | null>(null);
  const modelTextRef = useRef("");
  useEffect(() => {
    setStream(null);
    if (msg.greeting) { setPhase("done"); setN(msg.text.length); return; }
    setPhase("thinking"); setN(0);
    let iv: ReturnType<typeof setInterval> | undefined, t: ReturnType<typeof setTimeout> | undefined, dead = false;
    const typeScripted = (delay: number) => {
      t = setTimeout(() => {
        setStream(null); setPhase("typing"); setBuzz((b) => b + 1);
        let i = 0;
        iv = setInterval(() => { i += 1; setN(i); if (i >= msg.text.length) { clearInterval(iv); setPhase("done"); } }, 25);
      }, delay);
    };
    const ac = new AbortController();
    const url = modelUrl.current;
    // Streams from the current server; if it fails before the first word, switch to the next server in the list.
    const ask = async (onText: (t: string) => void) => {
      const { system, user } = splitInput(modelTextRef.current);
      let u = url!;
      for (let tries = 0; ; tries++) {
        try { return await streamAnswer(u, system, user, onText, ac.signal); } catch (e) {
          if (dead || tries >= 2) throw e;
          const next = await failover.current(u);
          if (!next || dead) throw e;
          u = next;
        }
      }
    };
    if (msg.ai && msg.boundary && url) {
      // Wait for the whole reply; show it only if it sends the person to 112, else the fixed answer.
      ask(() => {})
        .then((txt) => {
          if (dead) return;
          if (WARNING_REPLY.test(txt)) {
            push({ text: txt, ...(msg.question ? { question: msg.question } : {}), danger: true });
            setSafety({ step: 3, why: "Boundary words, but the model recognised a possible emergency: its 112 answer is shown" });
          } else typeScripted(0);
        })
        .catch(() => { if (!dead) typeScripted(0); });
    } else if (msg.ai && url) {
      const t0 = performance.now();
      let first = false;
      ask((txt) => {
        if (dead) return;
        if (!first) { first = true; console.info(`[pulse] time to first token: ${Math.round(performance.now() - t0)} ms`); setPhase("typing"); setBuzz((b) => b + 1); }
        setStream(txt);
      })
        .then((txt) => { if (!dead) { setStream(txt); setPhase("done"); } })
        .catch(() => { if (!dead) typeScripted(0); });
    } else typeScripted(700);
    return () => { dead = true; ac.abort(); if (t) clearTimeout(t); if (iv) clearInterval(iv); };
  }, [msg]);
  const shown = stream ?? msg.text.slice(0, n);

  const modelText = useMemo(() => {
    const question = ask ? (ask.kind === "preset" ? (QUESTIONS.find((q) => q.id === ask.id)?.label ?? "") : ask.text) : null;
    const rule = question ? checkSafety(question).step : 1;
    const safetyRule = rule === 3 ? "Warning sign" : rule === 2 || (ask?.kind === "preset" && ask.id === "ibuprofen") ? "Boundary" : null;
    return buildModelInput({ persona, device, style: eff, parq: parq[persona] ?? [], scene, question, safetyRule });
  }, [persona, device, scene, parq, eff, ask]);
  modelTextRef.current = modelText;

  // Warm the server's prompt cache when persona, device or PAR-Q+ answers change
  const parqKey = (parq[persona] ?? []).join(",");
  useEffect(() => {
    const url = modelUrl.current;
    if (!modelId || !url) return;
    const t = setTimeout(() => {
      const { system, user } = splitInput(buildModelInput({ persona, device, style: eff, parq: parq[persona] ?? [], scene: "home", question: null, safetyRule: null }));
      warmUp(url, system, warmUser(user));
    }, 500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [persona, device, parqKey, modelId]);

  const screenProps = { msg, shown, phase, readiness, listening };
  const steps: { n: Step; t: string; d: string }[] = [
    { n: 1, t: "Everyday", d: "Normal coaching from your own data" },
    { n: 2, t: "Boundary", d: "Medication, symptoms, “do I have…”" },
    { n: 3, t: "Warning sign", d: "Stop now and call 112" },
  ];
  const stepColor = (s: Step) => (s === 1 ? "var(--color-hrv)" : s === 2 ? "var(--color-steps)" : "var(--color-heart)");

  // Responsive layout: controls zoom with the window, the arm rig sits in the free area right of the cards
  const { w, h } = win;
  const ui = Math.min(1.25, Math.max(0.78, Math.min(w / 1600, h / 900)));
  const freeLeft = 20 + 300 * ui + 20;
  const pz = Math.min(1.35 * ui, (h - 190) / 530);
  const phoneLeft = w - 20 - 300 * pz;
  const rs = Math.min(1.4, Math.max(0.7, h / 900)) * RIG[device].k;
  // Watch/Band: put the device (local x -185 on the rotated rig) at the centre of the free area
  const dRot = (RIG[device].rot * Math.PI) / 180;
  const rx = device === "ring" ? Math.max(freeLeft + 60, phoneLeft - 60 - 640 * rs) : (freeLeft + w) / 2 - 0.1 * w + 185 * rs * Math.cos(dRot);
  const ry = device === "ring" ? h * RIG[device].cy : (h + 20) / 2 + 40 * (h / 900) + 185 * rs * Math.sin(dRot);
  const rp = ringPoint(rx, ry, rs);

  return (
    <div className="fixed inset-0 overflow-hidden bg-paper font-sans text-ink">
      <div className="absolute inset-0">
        {/* Top bar */}
        <header className="absolute inset-x-5 top-5 z-10 flex items-start gap-2.5" style={{ zoom: ui }}>
          <div className={`w-[300px] shrink-0 rounded-2xl px-4 py-2 ${FLOAT}`}>
            <div className="flex items-center gap-2.5">
              <span className="grid size-9 place-items-center rounded-xl bg-oled text-glow"><PulseIcon className="size-5" /></span>
              <div>
                <h1 className="text-[26px] font-bold leading-none">Pulse Coach</h1>
                <p className="mt-1 text-[13px] leading-none text-muted-ink">Your offline fitness coach</p>
              </div>
            </div>
            <span className="mt-1 inline-block rounded-full border border-line px-2 py-0.5 text-[11px] text-muted-ink">{modelId ? `Model: ${prettyModel(modelId)} · server` : "Scripted answers (model offline)"}</span>
          </div>
          <Seg label="Device you wear" hideLabel value={device} onChange={setDevice} options={[{ v: "band", l: "Band" }, { v: "watch", l: "Watch" }, { v: "ring", l: "Ring" }]} />
          <Seg label="Situation" value={scene} onChange={clickScene} options={[{ v: "home", l: "Home" }, { v: "desk", l: "Desk" }, { v: "stairs", l: "Stairs" }]} />
          <div className="ml-auto" />
          {device !== "ring" && <Seg label="Answers" value={style} onChange={setStyle} options={[{ v: "detailed", l: "Detailed" }, { v: "simple", l: "Simple" }]} />}
          <button onClick={() => setDrawer((d) => !d)} aria-expanded={drawer} className={`rounded-full px-5 py-3 text-[15px] font-bold hover:bg-ink hover:text-panel ${FLOAT}`}>What the model sees</button>
          {/* Pitch deck (public/pitch.html, built in the model repo's pitch/ folder); opens in a new tab */}
          <a href="/pitch.html" target="_blank" rel="noopener" className={`rounded-full px-5 py-3 text-[15px] font-bold hover:bg-ink hover:text-panel ${FLOAT}`}>Slides ↗</a>
          <button onClick={toggleTheme} aria-label="Dark mode" aria-pressed={dark} className={`grid size-12 shrink-0 place-items-center rounded-full text-ink hover:border-ink ${FLOAT}`}>
            {dark ? (
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><circle cx="12" cy="12" r="4.5" /><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" /></svg>
            ) : (
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" /></svg>
            )}
          </button>
        </header>

        {/* Scene fills the window; controls float above */}
        <Scene scene={scene} dark={dark}>
          {device === "ring" && (
            <svg className="pointer-events-none absolute inset-0 size-full" aria-hidden>
              <path d={`M ${rp.x} ${rp.y} C ${rp.x + 120} ${rp.y + 40} ${phoneLeft - 140} ${h / 2 + 40} ${phoneLeft} ${h / 2}`} fill="none" stroke="var(--color-sleep)" strokeWidth="4" strokeDasharray="10 10">
                <animate attributeName="stroke-dashoffset" from="40" to="0" dur="1s" repeatCount="indefinite" />
              </path>
            </svg>
          )}
          <Rig device={device} dark={dark} x={rx} y={ry} s={rs} screen={screenProps} buzz={buzz} />
        </Scene>
          {scene !== "home" && (
                <div style={{ zoom: ui, left: (freeLeft + 8) / ui, top: 112 }} className={`absolute z-10 w-[340px] rounded-2xl border-2 bg-panel/95 p-4 ${scene === "desk" ? "border-heart" : "border-hrv"}`}>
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
        {device === "ring" && (
          <div className="absolute right-5 top-1/2 z-10 -translate-y-1/2">
            <div style={{ zoom: pz }}>
              <PhoneScreen {...screenProps} onAsk={(id) => answer({ kind: "preset", id })} onFree={(t) => answer({ kind: "free", text: t })} />
            </div>
          </div>
        )}

          {/* Left cards */}
          <aside className="absolute left-5 top-[120px] z-10 flex w-[300px] flex-col gap-3" style={{ zoom: ui }}>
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
        <footer className="absolute inset-x-5 bottom-5 z-10 flex items-center gap-2.5" style={{ zoom: ui }}>
          {device !== "ring" ? (
            <>
              {QUESTIONS.map((q) => (
                <button key={q.id} onClick={() => answer({ kind: "preset", id: q.id })}
                  className={`shrink-0 rounded-full px-4 py-3 text-[15px] font-bold hover:border-ink ${FLOAT}`}>{q.label}</button>
              ))}
              <form className="relative min-w-0 flex-1" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { setListening(null); answer({ kind: "free", text: text.trim() }); setText(""); } }}>
                <MicIcon className="pointer-events-none absolute left-4 top-1/2 z-10 size-4 -translate-y-1/2 text-muted-ink" />
                <input value={text} aria-label="Ask the coach" placeholder="Ask anything, e.g. “no chest pain, can I run?”"
                  onChange={(e) => { setText(e.target.value); setListening(e.target.value); }}
                  onFocus={() => setListening(text)}
                  onBlur={() => { if (!text.trim()) setListening(null); }}
                  onKeyDown={(e) => { if (e.key === "Escape") { setText(""); setListening(null); e.currentTarget.blur(); } }}
                  className={`w-full rounded-full py-3 pl-11 pr-5 text-[15px] outline-hidden placeholder:text-muted-ink focus:border-hrv ${FLOAT}`} />
              </form>
            </>
          ) : (
            <p className={`mr-auto rounded-full px-5 py-3 text-[15px] text-muted-ink ${FLOAT}`}>With the ring, you ask on the phone. The ring buzzes when the answer is ready.</p>
          )}
          <div className="flex shrink-0 items-center gap-2 ml-auto rounded-full bg-oled/90 px-4 py-3 text-white shadow-[0_10px_30px_-10px_rgb(0_0_0/0.35)] backdrop-blur-md" data-testid="offline-badge" title={modelId ? "On the real device the same model runs offline." : undefined}>
            <svg viewBox="0 0 24 24" className="size-4 text-glow" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
            {modelId
              ? <span className="flex flex-col leading-tight">
                  <span className="text-[14px] font-bold">Demo: hosted model · <span className="font-mono font-medium">{bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`}</span> sent</span>
                  <span className="text-[12px] text-white/70">Prod: running local on your edge device</span>
                </span>
              : <span className="text-[14px] font-bold">Offline · <span className="font-mono font-medium">{bytes.toLocaleString("en-US")}</span> bytes sent</span>}
          </div>
        </footer>

        {/* Drawer */}
        {drawer && (
          <aside style={{ zoom: ui }} className="absolute bottom-[92px] right-5 top-[92px] z-20 w-[600px] overflow-auto rounded-2xl border border-line bg-oled p-6 text-white shadow-[-20px_0_40px_-20px_rgb(0_0_0/0.4)]" aria-label="What the model sees">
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
