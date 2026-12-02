import { describe, expect, it } from "vitest";
import { buildModelInput } from "@/lib/pulse/model";
import { clean, splitInput, warmUser } from "@/lib/pulse/llm";

const input = buildModelInput({ persona: "marco", device: "watch", style: "simple", parq: [], scene: "home", question: "Can I train hard today?", safetyRule: null });

describe("model request text", () => {
  it("SYSTEM is the 6-line instruction block, USER the rest after the blank line", () => {
    const { system, user } = splitInput(input);
    expect(system.split("\n")).toHaveLength(6);
    expect(system).toMatch(/^You are a fitness coach with a safety net/);
    expect(`${system}\n\n${user}`).toBe(input);
    expect(user).toMatch(/^Person: Marco/);
  });
  it("warm-up USER ends at the Main reason line", () => {
    expect(warmUser(splitInput(input).user).split("\n").at(-1)).toMatch(/^Main reason: /);
  });
  it("strips think blocks and markdown", () => {
    expect(clean("<think>x</think>\n**Rest** today.\n# Tip")).toBe("Rest today.\nTip");
  });
});
