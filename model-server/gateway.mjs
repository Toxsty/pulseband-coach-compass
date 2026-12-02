// Public gateway for the hosted demo: the only thing the Cloudflare tunnel points at.
// Forwards just two routes to llama-server (127.0.0.1:8093) and blocks everything else (/props, /slots, /completion …).
//   GET  /v1/models            -> model name for the UI
//   POST /v1/chat/completions  -> chat, streaming allowed; only known fields pass, max_tokens is capped
// Adds CORS so the published Lovable app can call it from the browser.
//
//   node model-server/gateway.mjs       (listens on 127.0.0.1:8095; UPSTREAM=… if llama-server is not on 8093)
//   ~/.local/bin/cloudflared tunnel --url http://127.0.0.1:8095
import http from "node:http";

const UPSTREAM = process.env.UPSTREAM ?? "http://127.0.0.1:8093";
const PORT = Number(process.env.PORT ?? 8095);
const MAX_BODY = 64 * 1024;
const MAX_TOKENS = 400;
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN ?? "*";

const cors = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
};

function send(res, status, obj) {
  res.writeHead(status, { ...cors, "Content-Type": "application/json" });
  res.end(JSON.stringify(obj));
}

function sanitize(body) {
  const msgs = Array.isArray(body.messages) ? body.messages : null;
  if (!msgs || msgs.length === 0 || msgs.length > 8) return null;
  const messages = [];
  for (const m of msgs) {
    if (!m || !["system", "user", "assistant"].includes(m.role) || typeof m.content !== "string") return null;
    messages.push({ role: m.role, content: m.content });
  }
  const num = (v, lo, hi, d) => (typeof v === "number" && v >= lo && v <= hi ? v : d);
  return {
    messages,
    stream: body.stream === true,
    temperature: num(body.temperature, 0, 1.5, 0.3),
    max_tokens: num(body.max_tokens, 1, MAX_TOKENS, 220),
    // Qwen3: no thinking block, as in the app and the tests
    chat_template_kwargs: { enable_thinking: false },
  };
}

const server = http.createServer(async (req, res) => {
  const path = (req.url ?? "/").split("?")[0];
  if (req.method === "OPTIONS") {
    res.writeHead(204, cors);
    return res.end();
  }
  try {
    if (req.method === "GET" && path === "/v1/models") {
      const r = await fetch(`${UPSTREAM}/v1/models`);
      const j = await r.json();
      return send(res, r.status, { object: "list", data: (j.data ?? []).map((m) => ({ id: m.id, object: "model" })) });
    }
    if (req.method === "GET" && path === "/health") return send(res, 200, { ok: true });
    if (req.method !== "POST" || path !== "/v1/chat/completions") return send(res, 404, { error: "not found" });

    let size = 0;
    const chunks = [];
    for await (const c of req) {
      size += c.length;
      if (size > MAX_BODY) return send(res, 413, { error: "request too large" });
      chunks.push(c);
    }
    let body;
    try {
      body = sanitize(JSON.parse(Buffer.concat(chunks).toString("utf8")));
    } catch {
      body = null;
    }
    if (!body) return send(res, 400, { error: "bad request" });

    const ac = new AbortController();
    res.on("close", () => ac.abort());
    const r = await fetch(`${UPSTREAM}/v1/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: ac.signal,
    });
    res.writeHead(r.status, {
      ...cors,
      "Content-Type": r.headers.get("content-type") ?? "application/json",
      "Cache-Control": "no-cache",
      "X-Accel-Buffering": "no",
    });
    for await (const c of r.body) res.write(c);
    res.end();
  } catch (err) {
    if (!res.headersSent) send(res, 502, { error: "model unavailable" });
    else res.end();
    if (err?.name !== "AbortError") console.error(new Date().toISOString(), err?.message ?? err);
  }
});

server.listen(PORT, "127.0.0.1", () => console.log(`gateway on http://127.0.0.1:${PORT} -> ${UPSTREAM}`));
