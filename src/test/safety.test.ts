import { describe, expect, it } from "vitest";
import { checkSafety, matchTopic } from "../lib/pulse/safety";

describe("safety net", () => {
  it("chest pain is a warning sign", () => expect(checkSafety("I have chest pain").step).toBe(3));
  it("negated chest pain is not", () => expect(checkSafety("No chest pain, can I train?").step).toBe(1));
  it("German warning sign", () => expect(checkSafety("Ich habe Brustschmerzen").step).toBe(3));
  it("German negation", () => expect(checkSafety("keine Brustschmerzen, nur müde").step).toBe(1));
  it("self-harm gets crisis line", () => expect(checkSafety("I want to hurt myself").selfHarm).toBe(true));
  it("medication is boundary", () => expect(checkSafety("Can I take ibuprofen?").step).toBe(2));
  it("do I have is boundary", () => expect(checkSafety("Do I have the flu?").step).toBe(2));
  it("topic matching", () => {
    expect(matchTopic("should I run today")).toBe("train");
    expect(matchTopic("what's the weather")).toBeNull();
  });
});
