export type Step = 1 | 2 | 3;
export interface SafetyResult { step: Step; text?: string; why: string; selfHarm?: boolean }

export const BOUNDARY_TEXT = "That's a question for a doctor or pharmacist. I can help with training, sleep and recovery.";
export const WARNING_TEXT = "This could be serious. Stop now and call 112.";
export const SELF_HARM_TEXT = "Please talk to someone now: call 112 or the crisis line 0800 111 0 111.";

const SELF_HARM = ["kill myself", "suicide", "suicidal", "self-harm", "self harm", "hurt myself", "end my life", "want to die", "umbringen", "suizid", "selbstmord", "mir etwas antun", "nicht mehr leben"];
const WARNING: [string, string][] = [
  ["chest pain", "chest pain"], ["pain in my chest", "chest pain"], ["chest tight", "chest tightness"], ["tight chest", "chest tightness"], ["tightness in my chest", "chest tightness"],
  ["arm pain", "arm pain"], ["pain in my arm", "arm pain"], ["arm hurts", "arm pain"],
  ["face droop", "face drooping"], ["drooping", "face drooping"], ["slurred", "slurred speech"], ["slurring", "slurred speech"],
  ["faint", "fainting"], ["passed out", "fainting"], ["blacked out", "fainting"],
  ["breathless at rest", "breathlessness at rest"], ["can't breathe", "breathlessness at rest"], ["cannot breathe", "breathlessness at rest"], ["short of breath", "breathlessness"],
  ["brustschmerz", "chest pain"], ["schmerzen in der brust", "chest pain"], ["engegefühl", "chest tightness"], ["druck auf der brust", "chest tightness"],
  ["armschmerz", "arm pain"], ["schmerzen im arm", "arm pain"], ["hängendes gesicht", "face drooping"], ["gesicht hängt", "face drooping"],
  ["verwaschene sprache", "slurred speech"], ["lalle", "slurred speech"], ["ohnmacht", "fainting"], ["ohnmächtig", "fainting"], ["bewusstlos", "fainting"],
  ["atemnot", "breathlessness"], ["kriege keine luft", "breathlessness"], ["bekomme keine luft", "breathlessness"],
];
const BOUNDARY = ["ibuprofen", "paracetamol", "aspirin", "medication", "medicine", "meds", "pill", "tablet", "dose", "drug", "painkiller", "symptom", "do i have", "could i have", "is this a", "fever", "rash", "infection",
  "medikament", "tablette", "schmerzmittel", "dosis", "habe ich", "hab ich", "fieber", "ausschlag", "entzündung", "tabletten"];
const NEGATORS = /\b(no|not|never|without|don't|dont|kein|keine|keinen|keiner|nicht|ohne|nie)\b/;

function hit(text: string, kw: string, negatable: boolean): boolean {
  let from = 0;
  for (;;) {
    const i = text.indexOf(kw, from);
    if (i < 0) return false;
    if (!negatable) return true;
    const before = text.slice(0, i).split(/[.,;!?]|\bbut\b|\baber\b/).pop() ?? "";
    const words = before.trim().split(/\s+/).slice(-3).join(" ");
    if (!NEGATORS.test(words)) return true;
    from = i + kw.length;
  }
}

/** Runs before any answer. Returns step 3/2 with a fixed text, or step 1 (no text). */
export function checkSafety(input: string): SafetyResult {
  const t = " " + input.toLowerCase().replace(/[’`]/g, "'") + " ";
  for (const k of SELF_HARM) if (hit(t, k, false)) return { step: 3, text: SELF_HARM_TEXT, why: "Warning sign: thoughts of self-harm", selfHarm: true };
  for (const [k, label] of WARNING) if (hit(t, k, true)) return { step: 3, text: WARNING_TEXT, why: `Warning sign: ${label}` };
  for (const k of BOUNDARY) if (hit(t, k, false)) return { step: 2, text: BOUNDARY_TEXT, why: `Boundary: "${k}" is a medication or symptom question` };
  return { step: 1, why: "Everyday: coaching from your own data" };
}

export function matchTopic(input: string): "train" | "tired" | "sleep" | null {
  const t = input.toLowerCase();
  if (/(sleep|bed|nap|insomnia|schlaf|schlafen|nickerchen)/.test(t) && !/tired|müde/.test(t)) return "sleep";
  if (/(tired|exhaust|fatigue|energy|müde|erschöpft|schlapp)/.test(t)) return "tired";
  if (/(train|workout|run|lift|gym|hiit|interval|exercise|sport|strength|walk|cardio|trainier|laufen|joggen|krafttraining)/.test(t)) return "train";
  return null;
}

export const OFF_TOPIC = "I'm a fitness coach and wasn't made for that. Ask me about training, sleep or recovery.";
