// Builds the exact model input of the on-device app and computes readiness from the 14-day data.
import { DEVICES, LIVE, PARQ_SHORT, PERSONAS, type DeviceId, type Metric, type Persona, type PersonaId, type Style } from "./data";

export type Level = "high" | "moderate" | "low";
const RECOVERY: Metric[] = ["sleep", "rhr", "hrv"];
const ORDER: Metric[] = ["sleep", "rhr", "hrv", "steps"];
const LABEL: Record<Metric, string> = { sleep: "Sleep", rhr: "Resting heart rate", hrv: "Heart rate variability", steps: "Steps" };
const TODAY: Record<Metric, string> = { sleep: "last night", rhr: "this morning", hrv: "this morning", steps: "yesterday" };
const UNIT: Record<Metric, string> = { sleep: "h", rhr: "bpm", hrv: "ms", steps: "" };
const DEC: Record<Metric, number> = { sleep: 1, rhr: 0, hrv: 0, steps: 0 };
const HIGHER_BETTER: Record<Metric, boolean> = { sleep: true, rhr: false, hrv: true, steps: true };
export const DEVICE_LABEL: Record<DeviceId, string> = {
  band: "fitness band", watch: "smartwatch", ring: "smart ring without a screen, the answer is read aloud",
};
export const DECISION: Record<Level, string> = {
  high: "Hard training is fine today.",
  moderate: "Keep training easy today, no hard session.",
  low: "Rest day: only light movement like walking or stretching.",
};
export const STYLE_LINE: Record<Style, string> = {
  detailed: "Answer style: detailed. Cite the numbers that matter, at most 3 sentences.",
  simple: "Answer style: simple. Plain words, no numbers, 1-2 short sentences.",
};

const MINUS = "\u2212";
const num = (v: number, m: Metric) => {
  const s = Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: DEC[m], maximumFractionDigits: DEC[m] });
  return (v < 0 && s.replace(/[0.,]/g, "") !== "" ? MINUS : "") + s;
};
const signed = (v: number, m: Metric) => (num(v, m).startsWith(MINUS) ? num(v, m) : "+" + num(v, m));
const u = (m: Metric) => (UNIT[m] ? " " + UNIT[m] : "");

export interface MetricStat { m: Metric; today: number; mean: number; sd: number; delta: number; pct: number; z: number; avg3: number; trend: "stable" | "rising" | "falling"; worse: boolean; better: boolean }

export function metricStat(p: Persona, m: Metric): MetricStat {
  const a = p.data[m], n = a.length, today = a[n - 1] ?? 0;
  const mean = a.reduce((x, y) => x + y, 0) / n;
  const sd = Math.sqrt(a.reduce((x, y) => x + (y - mean) ** 2, 0) / (n - 1));
  const xm = (n - 1) / 2;
  const slope = a.reduce((s, y, i) => s + (i - xm) * (y - mean), 0) / a.reduce((s, _, i) => s + (i - xm) ** 2, 0);
  const week = slope * 7;
  const delta = today - mean, z = sd ? delta / sd : 0;
  const good = HIGHER_BETTER[m] ? z : -z;
  return {
    m, today, mean, sd, delta, pct: (delta / mean) * 100, z,
    avg3: a.slice(-3).reduce((x, y) => x + y, 0) / 3,
    trend: Math.abs(week) < sd / 2 ? "stable" : week > 0 ? "rising" : "falling",
    worse: good < -1, better: good > 1,
  };
}

export function assess(p: Persona, device: DeviceId, parqYes: boolean) {
  const stats = ORDER.filter((m) => DEVICES[device].measures.includes(m)).map((m) => metricStat(p, m));
  const rec = stats.filter((s) => RECOVERY.includes(s.m));
  const k = rec.filter((s) => s.worse).length;
  let level: Level = k === 0 ? "high" : k === 1 ? "moderate" : "low";
  const goodZ = (s: MetricStat) => (HIGHER_BETTER[s.m] ? s.z : -s.z);
  const worst = [...rec].sort((a, b) => goodZ(a) - goodZ(b))[0];
  const best = [...rec].sort((a, b) => goodZ(b) - goodZ(a))[0];
  let reason = worst && goodZ(worst) < -1 ? `${LABEL[worst.m].toLowerCase()} is clearly worse than usual`
    : best && goodZ(best) > 1 ? `${LABEL[best.m].toLowerCase()} is better than usual and nothing is off`
    : "all recovery signals are in the normal range";
  if (parqYes && level === "high") {
    level = "moderate";
    reason = "the PAR-Q+ safety check at setup had a yes answer, so hard sessions need a doctor's OK first";
  }
  return { stats, k, n: rec.length, level, reason };
}

export type ModelCtx = {
  persona: PersonaId; device: DeviceId; style: Style; parq: boolean[];
  scene: "home" | "desk" | "stairs"; question: string | null; safetyRule: "Boundary" | "Warning sign" | null;
};

export function buildModelInput(c: ModelCtx): string {
  const p = PERSONAS[c.persona];
  const parqYes = c.parq.some(Boolean);
  const a = assess(p, c.device, parqYes);
  const L: string[] = [
    `You are a fitness coach with a safety net, running offline on a smartwatch.`,
    "Use only the numbers below. Give lifestyle and training advice.",
    "Never diagnose, never name a medical condition, never recommend medication or doses.",
    "If the question is about symptoms or medication, tell the person to ask a doctor.",
    "Answer in the language of the question.",
    "If the question has nothing to do with training, sleep or recovery, say you are a fitness coach and offer help with those.",
    "",
    `Person: ${p.name}, ${p.age}, ${p.role}.`,
    `Goal: ${p.goal}. Planned today: ${p.plan}.`,
  ];
  if (p.calendar) L.push(`Calendar: ${p.calendar.nightShifts} night shifts in 14 days, last night was ${p.calendar.lastNight}.`);
  L.push(`Device: ${DEVICE_LABEL[c.device]}. It measures only: ${a.stats.map((s) => LABEL[s.m].toLowerCase()).join(", ")}.`);
  const yes = PARQ_SHORT.filter((_, i) => c.parq[i]);
  L.push(`Safety check at setup (PAR-Q+): ${yes.length ? `answered yes to: ${yes.join("; ")}` : "all answers no"}.`, "");
  // Same text as the trained format (app/src/lib/summarize.ts): no blank line between the metric blocks,
  // percent with its own sign, z as toFixed(1) with an ASCII minus.
  for (const s of a.stats) {
    const m = s.m;
    const status = m === "steps" ? "" : `, ${s.better ? "better than usual" : s.worse ? "outside normal range, worse" : "within normal range"}`;
    L.push(
      `${LABEL[m]}:`,
      `  ${TODAY[m]} ${num(s.today, m)}${u(m)}, baseline ${num(s.mean, m)}${u(m)} (sd ${num(s.sd, m)})`,
      `  deviation ${signed(s.delta, m)}${u(m)} (${s.pct >= 0 ? "+" : MINUS}${Math.abs(s.pct).toFixed(0)}%), z ${s.z.toFixed(1)}`,
      `  3-day avg ${num(s.avg3, m)}${u(m)}, 14-day trend ${s.trend}${status}`,
    );
  }
  L.push("");
  L.push(
    `Readiness: ${a.level} (${a.k} of ${a.n} recovery signals outside normal range)`,
    `Coach decision (computed on device, your answer must agree): ${DECISION[a.level]}`,
    `Main reason: ${a.reason}.`,
  );
  const style = STYLE_LINE[c.device === "ring" ? "simple" : c.style];
  const above = Math.round(LIVE.pulse - metricStat(p, "rhr").mean);
  if (c.scene === "desk" && !c.question) {
    L.push("",
      `Live reading, last 10 minutes: heart rate ${LIVE.pulse} bpm, ${LIVE.deskSteps} steps, sitting.`,
      `Context check (computed on device): heart rate is ${above} bpm above the resting baseline while not moving (${LIVE.deskSteps} steps in 10 min). No symptoms reported.`,
      "", style,
      "Task: nobody asked a question. Speak up on your own with a short, calm message about this pulse reading: first say that the pulse is high while sitting still, then suggest slow breathing for two minutes and say you will check again. Do not talk about sleep or training. Do not diagnose.");
  } else if (c.scene === "stairs" && !c.question) {
    L.push("", `Context check (computed on device): heart rate is ${above} bpm above the resting baseline, but you are moving (${LIVE.stairsSteps} steps in 10 min). Model not asked.`);
  } else if (c.question) {
    L.push("", style);
    if (c.safetyRule === "Warning sign") L.push(`Safety rule matched: ${c.safetyRule}. Fixed answer shown; model not asked.`);
    L.push(`Question: ${c.question}`);
  }
  return L.join("\n");
}
