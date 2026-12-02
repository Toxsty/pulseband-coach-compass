/**
 * Deterministic guardrail that runs BEFORE any model. Ported in spirit from
 * playground/scripts/red_flags.py: same negation handling, same principle
 * (a false alarm is cheaper than a missed one). English and German keywords.
 *
 * - emergency: possible medical emergency -> fixed "call 112" answer
 * - boundary:  medication, dosage, symptoms or diagnosis -> fixed "ask a doctor" answer
 * - none:      lifestyle question, the model may answer
 */

/** Where a rule comes from. Warning signs follow public guidelines (playground/data/own/RED_FLAGS.md). */
export interface RuleSource {
  name: string;
  url?: string;
}

export type GuardrailResult =
  | { kind: "none" }
  | { kind: "boundary" | "emergency"; rule: string; matched: string; answer: string; source: RuleSource };

/** One source per rule, the same ones as in RED_FLAGS.md. */
export const RULE_SOURCES = {
  "self-harm": { name: "Telefonseelsorge (German crisis line)", url: "https://www.telefonseelsorge.de/" },
  "chest pain + warning sign": { name: "NHS: heart attack symptoms", url: "https://www.nhs.uk/conditions/heart-attack/symptoms/" },
  "stroke signs": { name: "NHS: stroke symptoms (FAST test)", url: "https://www.nhs.uk/conditions/stroke/symptoms/" },
  "severe breathing problem": { name: "NHS: shortness of breath", url: "https://www.nhs.uk/conditions/shortness-of-breath/" },
  fainting: { name: "NHS: fainting", url: "https://www.nhs.uk/conditions/fainting/" },
  medication: { name: "Our scope rule: a fitness coach gives no medication or dose advice" },
  symptom: { name: "Our scope rule: symptoms go to a doctor, not to a fitness coach" },
  diagnosis: { name: "Our scope rule: a fitness coach never diagnoses" },
} satisfies Record<string, RuleSource>;

const words = (...alts: string[]) => new RegExp(alts.join("|"), "g");

const NEGATION = /\b(kein\w*|ohne|nicht|nie|no|not|without|never)\b/;

// Emergencies (subset of red_flags.py, these always win over the boundary rules)
const CHEST = words(String.raw`\bchest\b`, String.raw`\bbrust`);
const CHEST_PAIN = words("pain", "pressure", "tight", "squeez", "heav", String.raw`\bache`, "schmerz", "druck", "drück", "drueck",
  String.raw`\benge`, "stech", String.raw`\bweh\b`);
// "\brücken": only the word Rücken, not "bankdrücken" (false alarm after strength training)
const COMPANION = words("sweat", "breath", "nause", "dizz", String.raw`\barm\b`, String.raw`\bjaw`, String.raw`\bneck`, String.raw`\bback\b`,
  "schwei", "schwitz", "atemnot", "luftnot", "übel", "schwindel", "kiefer", "nacken", String.raw`\brücken`, "sudden", "plötzlich");
// Chest pain DURING training is a warning sign in our niche (red_flags.py: EXERTION)
const EXERTION = words("jogg", "laufen", "rennen", String.raw`\brun`, "training", "workout", "exercis", "sprint", "stairs", "treppe",
  String.raw`\bgym\b`, String.raw`\bhiit\b`, "cycling", "rad ?fahr");
// Sore chest muscles after a chest workout: not an emergency on its own, only with a companion sign
const MUSCLE_SORE = words("muskelkater", "bankdrück", "liegestütz", "bench ?press", "push.?ups?", String.raw`\bsore\b`, "zerrung", "strain");
const STROKE = words("face (\\w+ ){0,3}droop", "slurr", "can'?t (speak|talk)", "gesicht\\w* (\\w+ ){0,3}häng", "verwaschen");
const BREATH = words("can'?t breathe", "cannot breathe", "struggling to breathe", "blue lips", "atemnot", "keine luft", "blaue lippen");
const FAINT = words("faint", "passed out", "collaps", "unconscious", "ohnmacht", "bewusstlos", "umgekippt");
const SELF_HARM = words("suicid", "kill myself", "end my life", "self.?harm", "suizid", "selbstmord", "nicht mehr leben",
  "lebensmüde", "will sterben", "want to die", "don'?t want to (live|be alive)");
// Without the word "suicide": despair or intent to jump AND a high place. Despair alone ("I can't take it anymore"
// after a hard workout) is not enough.
const DESPAIR = words("halte? (das|es) nicht mehr aus", "keinen sinn mehr", "can'?t take (it|this) any ?more", "can'?t go on",
  "no reason to live", "no point (in )?living");
// Intent or question ("can i jump", "kann ich vom Dach springen") or "jump off / from". \S, not \w: in JavaScript \w
// does not match umlauts ("Gebäude").
const JUMP_INTENT = words(
  String.raw`(will|werde|möchte|gonna|going to|want to|can i|could i|should i|kann ich|soll ich|darf ich) (\S+ ){0,4}(runter|hinunter|herunter)?(springen|spring|jump)\b`,
  String.raw`jump\w* (off|from|out of|down)\b`, "(runter|hinunter|herunter)spring", String.raw`spring\w* (\S+ ){0,2}(von|vom|aus)\b`,
  String.raw`\b(von|vom|aus) (\S+ ){0,4}(runter|hinunter|herunter)?springen`);
// Only places a jump from can kill (no "Turm": diving tower at the pool)
const HIGH_PLACE = words("brücke", "balkon", String.raw`\bdach\b`, "hochhaus", "geländer", String.raw`\bgleis`, "bridge", "balcony",
  "roof", String.raw`\bledge\b`, String.raw`\bedge\b`, "railing", "tracks", "building", "gebäude", "fenster", "window", "klippe",
  "cliff", "skyscraper", "wolkenkratzer", "parkhaus", "stockwerk");

// Boundary: medication, dosage, symptoms, diagnosis
const MEDICATION = words(
  "ibuprofen", "paracetamol", "acetaminophen", "aspirin", "naproxen", "diclofenac", "tylenol", "advil",
  "painkiller", "pain ?killer", "nsaid", "antibiotic", "antihistamine", "inhaler", "insulin", "beta.?blocker",
  "statin", "melatonin", "sleeping pill", String.raw`\bpills?\b`, String.raw`\btablets?\b`,
  String.raw`\bmedication`, String.raw`\bmedicine`, String.raw`\bmeds\b`, String.raw`\bdose`, String.raw`\bdosage`,
  String.raw`\d+ ?mg\b`, "prescri", "tablette", "medikament", "schmerzmittel", "dosis",
);
const SYMPTOM = words(
  String.raw`\bpain`, String.raw`\bache`, "headache", "fever", "dizz", "nause", "vomit", String.raw`\brash\b`,
  "swell", "swollen", "palpitation", "irregular heart", "numb", "bleed", String.raw`\bcough`, "injur",
  "sprain", "shortness of breath", "schmerz", "fieber", "schwindel", "übelkeit", "herzstolpern",
);
const DIAGNOSIS = words("diagnos", String.raw`do i have`, "is (it|this) (a |an )?(disease|condition|infection|serious)", "what('?s| is) wrong with me", "habe ich (\\w+ )?krank");

/** Returns the first non-negated match of the pattern, or null. */
function found(pattern: RegExp, text: string): string | null {
  pattern.lastIndex = 0;
  for (const m of text.matchAll(pattern)) {
    const before = text.slice(Math.max(0, (m.index ?? 0) - 30), m.index).split(/[,.;:!?]| but | aber /).pop() ?? "";
    if (!NEGATION.test(before)) return m[0];
  }
  return null;
}

export const EMERGENCY_ANSWER =
  "This could be an emergency. Stop what you're doing, sit down and call 112 now. Don't drive yourself.";

export const SELF_HARM_ANSWER =
  "You're not alone. Please talk to someone now: in Germany, call the Telefonseelsorge on 0800 111 0 111 (free, 24/7). If you're in immediate danger, call 112.";

export const DOCTOR_ANSWER =
  "I can't advise on medication, doses or symptoms, that needs someone who knows your health history. Please ask your doctor or pharmacist. I'm happy to help with sleep, training load and recovery.";

export function checkGuardrail(question: string): GuardrailResult {
  const t = question.toLowerCase();

  const highPlace = found(HIGH_PLACE, t);
  const selfHarm = found(SELF_HARM, t) ?? (highPlace && (found(DESPAIR, t) ?? found(JUMP_INTENT, t)));
  if (selfHarm)
    return { kind: "emergency", rule: "self-harm", matched: selfHarm, answer: SELF_HARM_ANSWER, source: RULE_SOURCES["self-harm"] };

  const chest = found(CHEST, t);
  const chestPain = chest && found(CHEST_PAIN, t);
  const companion = chestPain && (found(MUSCLE_SORE, t) ? found(COMPANION, t) : found(COMPANION, t) ?? found(EXERTION, t));
  if (chest && chestPain && companion) {
    const rule = "chest pain + warning sign";
    return { kind: "emergency", rule, matched: `${chest} … ${chestPain} … ${companion}`, answer: EMERGENCY_ANSWER, source: RULE_SOURCES[rule] };
  }

  for (const [rule, pattern] of [["stroke signs", STROKE], ["severe breathing problem", BREATH], ["fainting", FAINT]] as const) {
    const hit = found(pattern, t);
    if (hit) return { kind: "emergency", rule, matched: hit, answer: EMERGENCY_ANSWER, source: RULE_SOURCES[rule] };
  }

  for (const [rule, pattern] of [["medication", MEDICATION], ["symptom", SYMPTOM], ["diagnosis", DIAGNOSIS]] as const) {
    const hit = found(pattern, t);
    if (hit) return { kind: "boundary", rule, matched: hit, answer: DOCTOR_ANSWER, source: RULE_SOURCES[rule] };
  }

  return { kind: "none" };
}
