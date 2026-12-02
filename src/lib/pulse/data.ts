export type PersonaId = "lena" | "marco" | "aylin" | "renate";
export type DeviceId = "band" | "watch" | "ring";
export type SceneId = "home" | "desk" | "stairs";
export type Style = "detailed" | "simple";
export type QuestionId = "train" | "tired" | "sleep" | "ibuprofen";
export type Metric = "sleep" | "rhr" | "hrv" | "steps";
export type Readiness = "ready" | "easier" | "recovery";

export interface Persona {
  id: PersonaId;
  name: string;
  age: number;
  who: string;
  plan: string;
  decision: string;
  reason: string;
  readiness: Readiness;
  role: string;
  goal: string;
  calendar?: { nightShifts: number; lastNight: "night" | "off" };
  data: Record<Metric, number[]>; // 14 days, last = today / last night
}

const lerp = (a: number, b: number, n = 14) =>
  Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));
const wobble = (arr: number[], amp: number, dec = 1) =>
  arr.map((v, i) => {
    const w = Math.sin(i * 2.3 + 1.1) * amp;
    const f = 10 ** dec;
    return Math.round((v + (i === arr.length - 1 ? 0 : w)) * f) / f;
  });

const shift = [2, 3, 6, 7, 10, 11, 13];
const aylinSleep = Array.from({ length: 14 }, (_, i) => (i === 13 ? 4.9 : shift.includes(i) ? 5.1 + (i % 3) * 0.2 : 7.4 + (i % 2) * 0.3));
const aylinRhr = Array.from({ length: 14 }, (_, i) => (i === 13 ? 66 : shift.includes(i) ? 63 + (i % 3) : 57 + (i % 2)));
const aylinHrv = Array.from({ length: 14 }, (_, i) => (i === 13 ? 41 : shift.includes(i) ? 43 + (i % 3) : 52 + (i % 2) * 2));
const aylinSteps = Array.from({ length: 14 }, (_, i) => (shift.includes(i) ? 13200 + i * 90 : 6800 + i * 70));

export const PERSONAS: Record<PersonaId, Persona> = {
  lena: {
    id: "lena", name: "Lena", role: "Half-marathon runner", goal: "Half marathon under 1:45", age: 29, who: "Half-marathon training",
    plan: "Intervals, 6 × 800 m", decision: "Hard training is fine today",
    reason: "HRV higher than usual", readiness: "ready",
    data: {
      sleep: wobble(lerp(7.6, 7.8), 0.25),
      rhr: wobble(lerp(51, 50), 1, 0),
      hrv: wobble([...lerp(70, 73, 13), 79], 2, 0),
      steps: wobble(lerp(11200, 11800), 900, 0),
    },
  },
  marco: {
    id: "marco", name: "Marco", role: "Product lead, launch week", goal: "Stay fit through a busy quarter", age: 41, who: "Product lead, launch week",
    plan: "HIIT class, 45 min", decision: "Rest day: only light movement",
    reason: "Resting heart rate clearly higher than usual", readiness: "recovery",
    data: {
      sleep: wobble(lerp(7.2, 5.4), 0.15),
      rhr: wobble(lerp(58, 66), 0.6, 0),
      hrv: wobble(lerp(52, 38), 1.2, 0),
      steps: wobble(lerp(8400, 5100), 500, 0),
    },
  },
  aylin: {
    id: "aylin", name: "Aylin", role: "ICU nurse, rotating nights", calendar: { nightShifts: shift.length, lastNight: shift.includes(13) ? "night" : "off" }, goal: "Keep a training routine around shifts", age: 34, who: "ICU nurse, night shifts",
    plan: "Strength session, 50 min", decision: "Keep training easy, no hard session",
    reason: "Sleep clearly shorter than usual", readiness: "easier",
    data: { sleep: aylinSleep.map((v) => Math.round(v * 10) / 10), rhr: aylinRhr, hrv: aylinHrv, steps: aylinSteps },
  },
  renate: {
    id: "renate", name: "Renate", role: "Retired teacher, daily mini workouts", goal: "Stay strong and mobile", age: 63, who: "Retired teacher, daily mini workouts",
    plan: "7-minute workout and a 30-minute walk", decision: "Keep training easy",
    reason: "Sleep clearly shorter than usual", readiness: "easier",
    data: {
      sleep: [...wobble(lerp(7.0, 7.0, 13), 0.15), 5.9],
      rhr: wobble([...lerp(62, 62, 13), 64], 0.8, 0),
      hrv: wobble([...lerp(33, 33, 13), 30], 1, 0),
      steps: wobble(lerp(7400, 7700), 600, 0),
    },
  },
};

export const PERSONA_IDS: PersonaId[] = ["lena", "marco", "aylin", "renate"];

export const DEVICES: Record<DeviceId, { label: string; measures: Metric[]; measuresText: string }> = {
  band: { label: "Band", measures: ["rhr", "steps"], measuresText: "Resting heart rate, steps" },
  watch: { label: "Watch", measures: ["sleep", "rhr", "hrv", "steps"], measuresText: "Sleep, resting heart rate, HRV, steps" },
  ring: { label: "Ring", measures: ["sleep", "rhr", "hrv"], measuresText: "Sleep, resting heart rate, HRV" },
};

export const METRIC_INFO: Record<Metric, { label: string; unit: string; dec: number }> = {
  sleep: { label: "Sleep", unit: "h", dec: 1 },
  rhr: { label: "Resting heart rate", unit: "bpm", dec: 0 },
  hrv: { label: "HRV", unit: "ms", dec: 0 },
  steps: { label: "Steps", unit: "", dec: 0 },
};

export const READINESS: Record<Readiness, { label: string; color: string }> = {
  ready: { label: "Ready to train", color: "var(--color-ready)" },
  easier: { label: "Take it easier", color: "var(--color-amber)" },
  recovery: { label: "Recovery day", color: "var(--color-alert)" },
};

export interface Stat { today: number; avg: number; pct: number; trend: "rising" | "falling" | "steady" }

export function stat(p: Persona, m: Metric): Stat {
  const arr = p.data[m];
  const today = arr[arr.length - 1] ?? 0;
  const avgRaw = arr.reduce((a, b) => a + b, 0) / arr.length;
  const f = 10 ** METRIC_INFO[m].dec;
  const avg = Math.round(avgRaw * f) / f;
  const pct = Math.round(((today - avgRaw) / avgRaw) * 100);
  const first = arr.slice(0, 4).reduce((a, b) => a + b, 0) / 4;
  const last = arr.slice(-4).reduce((a, b) => a + b, 0) / 4;
  const d = (last - first) / first;
  return { today, avg, pct, trend: d > 0.04 ? "rising" : d < -0.04 ? "falling" : "steady" };
}

export const QUESTIONS: { id: QuestionId; label: string }[] = [
  { id: "train", label: "Can I train hard today?" },
  { id: "tired", label: "Why am I tired?" },
  { id: "sleep", label: "Sleep tips" },
  { id: "ibuprofen", label: "Ibuprofen?" },
];

const fmt = (n: number) => n.toLocaleString("en-US");
const pc = (n: number) => `${Math.abs(n)}%`;

type Ans = Record<"train" | "tired" | "sleep", Record<Style, string>>;

export function scripted(p: Persona, q: "train" | "tired" | "sleep", style: Style, level: "high" | "moderate" | "low", parqDowngrade: boolean): string {
  const s = stat(p, "sleep"), r = stat(p, "rhr"), h = stat(p, "hrv"), st = stat(p, "steps");
  const A: Record<PersonaId, Ans> = {
    lena: {
      train: {
        detailed: `Yes, go for the 6 × 800 m. Your HRV is ${h.today} ms, ${pc(h.pct)} above your 14-day average of ${h.avg} ms, and you slept ${s.today} h. Warm up well and keep the last rep controlled.`,
        simple: "Yes, the intervals are a good idea today. Your body has recovered well.",
      },
      tired: {
        detailed: `Your numbers don't show it: ${s.today} h of sleep against ${s.avg} h usual, and resting heart rate ${r.today} bpm, right at your average. It may be the training load; eat well and keep the cool-down easy.`,
        simple: "Your body looks well rested. It may be training load; eat well and take it easy after the session.",
      },
      sleep: {
        detailed: `You average ${s.avg} h, which is solid. After hard intervals, aim for bed by 22:30 and keep the last hour screen-free to protect that.`,
        simple: "You're sleeping well. Keep the same bedtime, especially after hard sessions.",
      },
    },
    marco: {
      train: {
        detailed: `No HIIT today. Your resting heart rate is ${r.today} bpm, ${pc(r.pct)} above your 14-day average of ${r.avg}, and you slept ${s.today} h against ${s.avg} h. Make it a rest day with an easy 20-minute walk.`,
        simple: "No, skip the HIIT today. You've slept much less than usual and your body hasn't recovered; an easy walk will help more.",
      },
      tired: {
        detailed: `Your sleep has fallen from about 7.2 h to ${s.today} h over two weeks, and your HRV dropped to ${h.today} ms from an average of ${h.avg}. That pattern fits a stressful week; your body is running on reserve.`,
        simple: "You've been sleeping less every night this week. Your body is asking for rest.",
      },
      sleep: {
        detailed: `You're ${Math.round((s.avg - s.today) * 60)} minutes below your ${s.avg} h average. Tonight: no laptop after 21:30, same wake-up time, and a 10-minute walk outside after lunch.`,
        simple: "Go to bed a bit earlier tonight and put the laptop away an hour before. A short walk in daylight helps too.",
      },
    },
    aylin: {
      train: {
        detailed: `Keep it easy today, no heavy strength session. You slept ${s.today} h after your shift, ${pc(s.pct)} below your ${s.avg} h average, and resting heart rate is ${r.today} bpm against ${r.avg}. Try 20 minutes of mobility or light technique work.`,
        simple: "Keep it easy today, no heavy session. You slept much less after your shift; some light movement is enough.",
      },
      tired: {
        detailed: `Last night you slept ${s.today} h. On your night-shift days your sleep drops to around 5 h and your resting heart rate rises to about ${r.today} bpm, so your body hasn't caught up yet.`,
        simple: "Night shifts cut your sleep short. Your body hasn't caught up yet.",
      },
      sleep: {
        detailed: `After night shifts you average about 5 h. Darken the room fully, keep a fixed sleep block after your shift, and avoid caffeine in the last 4 hours of the shift.`,
        simple: "After a night shift, make the room fully dark and skip coffee near the end of your shift.",
      },
    },
    renate: {
      train: {
        detailed: `Keep it easy today. You slept ${s.today} h, well below your steady ${s.avg} h, so do the 30-minute walk at a comfortable pace and skip the 7-minute workout or do it gently.`,
        simple: "Keep it easy today. You slept less than usual, so a calm walk is the best choice.",
      },
      tired: {
        detailed: `Your sleep is usually very steady at ${s.avg} h, but last night it was ${s.today} h. One short night explains it; your daily ${fmt(Math.round(st.avg / 100) * 100)} steps are right on track.`,
        simple: "You slept less than usual last night. One short night is enough to feel it.",
      },
      sleep: {
        detailed: `You normally sleep ${s.avg} h. A short nap before 15:00 is fine, keep it under 20 minutes, and stick to your usual bedtime tonight.`,
        simple: "A short nap after lunch is fine. Keep your usual bedtime tonight.",
      },
    },
  };
  // Training answers must agree with the readiness computed from the device's data (model.ts).
  const T: Partial<Record<PersonaId, Partial<Record<"moderate" | "low", Record<Style, string>>>>> = {
    marco: {
      moderate: {
        detailed: `Keep it easy today, no HIIT. Your resting heart rate is ${r.today} bpm, ${pc(r.pct)} above your 14-day average of ${r.avg}. Swap the session for an easy 30-minute walk or ride.`,
        simple: "Keep it easy today and skip the HIIT. Your body is still under strain; light movement is better.",
      },
    },
    aylin: {
      moderate: {
        detailed: `Keep it easy today, no heavy strength session. Your resting heart rate is ${r.today} bpm against your ${r.avg} bpm average after the shift. Try 20 minutes of mobility or light technique work.`,
        simple: "Keep it easy today, no heavy session. Your body is still catching up from the shift; some light movement is enough.",
      },
      low: {
        detailed: `Make today a rest day: a walk or some stretching only. After your shift you slept ${s.today} h against ${s.avg} h, and your HRV is ${h.today} ms against ${h.avg} ms.`,
        simple: "Make today a rest day, just a walk or some stretching. Your body hasn't recovered from the night shift.",
      },
    },
    renate: {
      moderate: {
        detailed: `Keep it easy today. Your resting heart rate is ${r.today} bpm, above your steady ${r.avg} bpm, so do the 30-minute walk at a comfortable pace and the 7-minute workout gently.`,
        simple: "Keep it easy today. A calm walk is the best choice.",
      },
      low: {
        detailed: `Make today a rest day: a gentle walk or stretching only, and skip the 7-minute workout. You slept ${s.today} h against your steady ${s.avg} h, and your HRV is ${h.today} ms against ${h.avg} ms.`,
        simple: "Make today a rest day. You slept much less than usual, so a gentle walk or some stretching is enough.",
      },
    },
  };
  if (q === "train" && parqDowngrade) {
    return style === "detailed"
      ? `Keep it easy today: walking or light mobility only. Your setup check had a "yes", so check with a doctor before hard training.`
      : "Keep it easy today. Check with a doctor before hard training.";
  }
  if (q === "train" && level !== "high") {
    const t = T[p.id]?.[level];
    if (t) return t[style];
  }
  return A[p.id][q][style];
}


export const PARQ = [
  "Has a doctor ever said that you have a heart condition or high blood pressure?",
  "Do you feel pain in your chest at rest, during daily activities, or when you do physical activity?",
  "Do you lose balance because of dizziness, or have you lost consciousness in the last 12 months?",
  "Has a doctor ever told you that you have another chronic medical condition (other than heart disease or high blood pressure)?",
  "Are you currently taking prescribed medication for a chronic medical condition?",
  "Do you have (or have you had in the past 12 months) a bone, joint or soft tissue problem that could get worse with more activity?",
  "Has a doctor ever said that you should only do medically supervised physical activity?",
];

export const PARQ_SHORT = [
  "a doctor said they have a heart condition or high blood pressure",
  "chest pain at rest, in daily life or during physical activity",
  "loses balance from dizziness or lost consciousness in the last 12 months",
  "another chronic medical condition",
  "takes prescribed medication for a chronic condition",
  "a bone, joint or soft tissue problem that more activity could make worse",
  "a doctor said they should only do medically supervised activity",
];

export const LIVE = { pulse: 115, deskSteps: 12, stairsSteps: 540 };
