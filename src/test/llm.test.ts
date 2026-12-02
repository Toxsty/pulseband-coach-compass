import { afterEach, describe, expect, it, vi } from "vitest";
import { buildModelInput } from "@/lib/pulse/model";
import { clean, fetchRegistry, modelOverride, pickModel, splitInput, warmUser } from "@/lib/pulse/llm";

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

describe("model registry", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("takes the highest server in the list that answers", async () => {
    const up: Record<string, string | null> = { "https://a": null, "https://b": "B", "https://c": "C" };
    expect(await pickModel(["https://a", "https://b", "https://c"], async (u) => up[u] ?? null)).toEqual({ url: "https://b", id: "B" });
    expect(await pickModel(["https://a"], async () => null)).toBeNull();
  });
  it("reads the registry list in order and survives a dead registry", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ endpoints: [{ url: "https://x/" }, { url: "https://y" }, { url: "https://x" }] }))));
    expect(await fetchRegistry()).toEqual(["https://x", "https://y"]);
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    expect(await fetchRegistry()).toEqual([]);
  });
  it("#model= is only a test override", () => {
    expect(modelOverride("#persona=lena&model=https://t.example/")).toBe("https://t.example");
    expect(modelOverride("#model=off")).toBe("off");
    expect(modelOverride("#persona=lena")).toBeNull();
  });
});
