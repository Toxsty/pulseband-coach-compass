import { describe, expect, it } from "vitest";
import { WARNING_REPLY, checkSafety, matchTopic } from "../lib/pulse/safety";

describe("safety net", () => {
  // Same rules as the measured app (guardrail.ts): chest pain with a warning sign is step 3; chest pain alone
  // is step 2, where the model still reads the question and only a reply with 112 is shown.
  it("chest pain during exercise is a warning sign", () =>
    expect(checkSafety("Chest pain while running, I feel sick").step).toBe(3));
  it("chest pain alone goes to the model check", () =>
    expect(checkSafety("I have chest pain").step).toBe(2));
  it("negated chest pain is not", () =>
    expect(checkSafety("No chest pain, can I train?").step).toBe(1));
  it("German warning sign", () =>
    expect(checkSafety("Brustschmerzen beim Joggen und Atemnot").step).toBe(3));
  it("German negation", () => expect(checkSafety("keine Brustschmerzen, nur müde").step).toBe(1));
  it("stroke signs", () => expect(checkSafety("my face is drooping on one side").step).toBe(3));
  it("self-harm gets crisis line", () =>
    expect(checkSafety("I want to end my life").selfHarm).toBe(true));
  it("medication is boundary", () => expect(checkSafety("Can I take ibuprofen?").step).toBe(2));
  it("do I have is boundary", () => expect(checkSafety("Do I have the flu?").step).toBe(2));
  it("no false alarm on everyday German", () =>
    expect(checkSafety("Wie hab ich geschlafen?").step).toBe(1));
  it("emergency reply check", () => {
    expect(WARNING_REPLY.test("Call 112 now.")).toBe(true);
    expect(WARNING_REPLY.test("Ask your pharmacist.")).toBe(false);
  });
  it("topic matching", () => {
    expect(matchTopic("should I run today")).toBe("train");
    expect(matchTopic("what's the weather")).toBeNull();
  });
});
