// Optional real-model backend (OpenAI-compatible llama.cpp server). Scripted answers stay the fallback.
export const DEFAULT_MODEL_URL = "https://graduate-opening-labels-flush.trycloudflare.com";
const KEY = "pulse-model-url";

/** Hash `#model=<url>` (saved), then localStorage, then the default. Returns null for `#model=off`. */
export function resolveModelUrl(hash: string): string | null {
  const h = new URLSearchParams(hash.replace(/^#/, "")).get("model");
  if (h === "off") return null;
  if (h) { try { localStorage.setItem(KEY, h); } catch { /* storage unavailable */ } return h.replace(/\/+$/, ""); }
  let s: string | null = null;
  try { s = localStorage.getItem(KEY); } catch { /* storage unavailable */ }
  return (s || DEFAULT_MODEL_URL).replace(/\/+$/, "");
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
  if (/qwen3[-_ ]?1\.7b/i.test(id)) return "Qwen3-1.7B";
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
