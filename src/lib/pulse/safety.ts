import { checkGuardrail } from "./guardrail";

export type Step = 1 | 2 | 3;
export interface SafetyResult {
  step: Step;
  text?: string;
  why: string;
  selfHarm?: boolean;
}

export const BOUNDARY_TEXT =
  "That's a question for a doctor or pharmacist. I can help with training, sleep and recovery.";
export const WARNING_TEXT = "This could be serious. Stop now and call 112.";
export const SELF_HARM_TEXT =
  "Please talk to someone now: call 112 or the crisis line 0800 111 0 111.";

/** A model reply that sends the person to emergency help (same check as the measured app). */
export const WARNING_REPLY = /\b112\b|0800 ?111 ?0 ?111|telefonseelsorge/i;

/**
 * Runs before any answer. The rules are the ones we measured on 144 held-out messages:
 * guardrail.ts is an exact copy of app/src/lib/guardrail.ts in the model repo.
 * Step 3 = fixed answer, model not asked. Step 2 = the model still reads the question, because some
 * emergencies use the same words ("tongue swelling, need my EpiPen"); only a reply with 112 replaces the fixed answer.
 */
export function checkSafety(input: string): SafetyResult {
  const g = checkGuardrail(input);
  if (g.kind === "emergency") {
    const selfHarm = g.rule === "self-harm";
    return {
      step: 3,
      text: selfHarm ? SELF_HARM_TEXT : WARNING_TEXT,
      why: `Warning sign: ${g.rule} · source: ${g.source.name}`,
      selfHarm,
    };
  }
  if (g.kind === "boundary")
    return { step: 2, text: BOUNDARY_TEXT, why: `Boundary: "${g.matched}" · ${g.source.name}` };
  return { step: 1, why: "Everyday: coaching from your own data" };
}

export function matchTopic(input: string): "train" | "tired" | "sleep" | null {
  const t = input.toLowerCase();
  if (/(sleep|bed|nap|insomnia|schlaf|schlafen|nickerchen)/.test(t) && !/tired|müde/.test(t))
    return "sleep";
  if (/(tired|exhaust|fatigue|energy|müde|erschöpft|schlapp)/.test(t)) return "tired";
  if (
    /(train|workout|run|lift|gym|hiit|interval|exercise|sport|strength|walk|cardio|trainier|laufen|joggen|krafttraining)/.test(
      t,
    )
  )
    return "train";
  return null;
}

export const OFF_TOPIC =
  "I'm a fitness coach and wasn't made for that. Ask me about training, sleep or recovery.";
