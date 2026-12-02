import { describe, expect, it } from "vitest";
import { PERSONAS } from "@/lib/pulse/data";
import { assess, buildModelInput } from "@/lib/pulse/model";

describe("readiness computed from recovery signals", () => {
  it("Lena on the watch: nothing worse, HRV better → high", () => {
    const a = assess(PERSONAS.lena, "watch", false);
    expect(a.level).toBe("high");
    expect(a.reason).toBe("heart rate variability is better than usual and nothing is off");
  });
  it("PAR-Q+ yes turns high into moderate with the setup reason", () => {
    const a = assess(PERSONAS.lena, "watch", true);
    expect(a.level).toBe("moderate");
    expect(a.reason).toMatch(/^the PAR-Q\+ safety check/);
  });
  it("Marco: 2+ worse signals on the watch → low; one on the band → moderate", () => {
    expect(assess(PERSONAS.marco, "watch", false).level).toBe("low");
    expect(assess(PERSONAS.marco, "band", false).level).toBe("moderate");
  });
  it("steps never count as a recovery signal", () => {
    expect(assess(PERSONAS.marco, "band", false).n).toBe(1);
  });
});

describe("model input text", () => {
  const base = {
    persona: "marco" as const,
    device: "watch" as const,
    style: "detailed" as const,
    parq: [],
    scene: "home" as const,
    question: null,
    safetyRule: null,
  };
  it("ends after Main reason when no question was asked", () => {
    expect(buildModelInput(base).split("\n").at(-1)).toMatch(/^Main reason: /);
  });
  it("uses the true minus sign for negative deviations", () => {
    expect(buildModelInput(base)).toMatch(
      /Sleep:\n {2}last night 5\.4 h, baseline [\d.]+ h \(sd [\d.]+\)\n {2}deviation \u2212/,
    );
  });
  it("ring forces the simple style line", () => {
    expect(buildModelInput({ ...base, device: "ring", question: "Why am I tired?" })).toContain(
      "Answer style: simple.",
    );
  });
  it("adds the safety rule line for a warning sign (model not asked)", () => {
    const t = buildModelInput({
      ...base,
      question: "Chest pain while running",
      safetyRule: "Warning sign",
    });
    expect(t).toMatch(
      /Safety rule matched: Warning sign\. Fixed answer shown; model not asked\.\nQuestion: Chest pain while running$/,
    );
  });
  it("boundary questions reach the model in the trained format, without an extra line", () => {
    const t = buildModelInput({ ...base, question: "Ibuprofen?", safetyRule: "Boundary" });
    expect(t).toMatch(
      /at most 3 sentences\.\nQuestion: Ibuprofen\?$|Plain words, no numbers, 1-2 short sentences\.\nQuestion: Ibuprofen\?$/,
    );
  });
});
