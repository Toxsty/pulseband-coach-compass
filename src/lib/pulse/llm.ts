// Optional real-model backend (OpenAI-compatible llama.cpp server behind a tunnel). Scripted answers stay the fallback.
// The model addresses are not in the app URL: the app reads an ordered list from this registry
// (model-server/registry, UI at https://pulse-coach-demo.vercel.app/endpoints) and uses the first one that answers.
export const REGISTRY_URL = "https://pulse-coach-demo.vercel.app/api/endpoints";

const norm = (u: string) => u.trim().replace(/\/+$/, "");

/** `#model=<url>` from the page address, only for testing (not saved). `"off"` = scripted answers only. */
export function modelOverride(hash: string): string | null {
  const h = new URLSearchParams(hash.replace(/^#/, "")).get("model");
  return h ? (h === "off" ? "off" : norm(h)) : null;
}

/** The registry's model URLs, top to bottom ([] if the registry cannot be reached). */
export async function fetchRegistry(registry = REGISTRY_URL): Promise<string[]> {
  try {
    const r = await fetch(registry, { cache: "no-store", signal: AbortSignal.timeout(5000) });
    if (!r.ok) return [];
    const j = await r.json();
    const list: unknown[] = Array.isArray(j?.endpoints) ? j.endpoints : [];
    const urls = list.map((e) => (e as { url?: unknown })?.url).filter((u): u is string => typeof u === "string");
    return [...new Set(urls.map(norm))];
  } catch { return []; }
}

/** Probes all URLs at once and returns the highest one in the list that answers, or null. */
export async function pickModel(urls: string[], probe: (u: string) => Promise<string | null> = probeModel): Promise<{ url: string; id: string } | null> {
  const ids = await Promise.all(urls.map((u) => probe(u)));
  const i = ids.findIndex((id) => id);
  return i < 0 ? null : { url: urls[i]!, id: ids[i]! };
}

/** SYSTEM = first 6 lines; USER = everything after the blank line that follows them. */
export function splitInput(input: string): { system: string; user: string } {
  const L = input.split("\n");
  return { system: L.slice(0, 6).join("\n"), user: L.slice(7).join("\n") };
}
/** USER text up to and including the "Main reason:" line (for the prompt-cache warm-up). */
export function warmUser(user: string): string {
  const L = user.split("\n");
  const i = L.findIndex((l) => l.startsWith("Main reason: "));
  return (i < 0 ? L : L.slice(0, i + 1)).join("\n");
}

export function prettyModel(id: string): string {
  return id.split(/[\\/]/).pop()!.replace(/\.gguf$/i, "");
}

export async function probeModel(url: string): Promise<string | null> {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), 3000);
  try {
    const r = await fetch(`${url}/v1/models`, { signal: ac.signal });
    if (!r.ok) return null;
    const j = await r.json();
    return String(j?.data?.[0]?.id ?? "model");
  } catch { return null; } finally { clearTimeout(t); }
}

const body = (system: string, user: string, extra: Record<string, unknown>) => JSON.stringify({
  messages: [{ role: "system", content: system }, { role: "user", content: user }],
  ...extra, chat_template_kwargs: { enable_thinking: false },
});

export function warmUp(url: string, system: string, user: string) {
  fetch(`${url}/v1/chat/completions`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: body(system, user, { stream: false, temperature: 0.3, max_tokens: 1 }),
  }).catch(() => { /* ignored */ });
}

/** Removes <think> blocks (also an unfinished one) and Markdown emphasis/headings. */
export function clean(raw: string): string {
  return raw
    .replace(/<think>[\s\S]*?(<\/think>|$)/g, "")
    .replace(/\*\*|__/g, "")
    .replace(/^\s*#+\s*/gm, "")
    .replace(/^\s+/, "");
}

/**
 * Streams an answer. onText gets the cleaned text so far. Resolves with the final text,
 * or rejects if nothing usable arrived (failure or no first token within 12 s).
 */
export async function streamAnswer(url: string, system: string, user: string, onText: (t: string) => void, signal: AbortSignal): Promise<string> {
  const ac = new AbortController();
  const stop = () => ac.abort();
  signal.addEventListener("abort", stop);
  let raw = "", got = false;
  const first = setTimeout(() => { if (!got) ac.abort(); }, 12000);
  try {
    const r = await fetch(`${url}/v1/chat/completions`, {
      method: "POST", headers: { "Content-Type": "application/json" }, signal: ac.signal,
      body: body(system, user, { stream: true, temperature: 0.3, max_tokens: 220 }),
    });
    if (!r.ok || !r.body) throw new Error(`HTTP ${r.status}`);
    const rd = r.body.getReader(), dec = new TextDecoder();
    let buf = "";
    outer: for (;;) {
      const { done, value } = await rd.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let nl: number;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nl).trim(); buf = buf.slice(nl + 1);
        if (!line.startsWith("data:")) continue;
        const d = line.slice(5).trim();
        if (d === "[DONE]") break outer;
        try {
          const c = JSON.parse(d)?.choices?.[0]?.delta?.content;
          if (typeof c === "string" && c) {
            raw += c;
            const t = clean(raw);
            if (t) { got = true; onText(t); }
          }
        } catch { /* partial line */ }
      }
    }
  } catch (e) {
    if (!clean(raw).trim()) throw e;
  } finally {
    clearTimeout(first); signal.removeEventListener("abort", stop);
  }
  const t = clean(raw).trim();
  if (!t) throw new Error("empty");
  return t;
}
