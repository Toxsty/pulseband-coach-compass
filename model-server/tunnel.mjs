// Starts a Cloudflare quick tunnel to the gateway and registers its address in the model registry,
// so the demo app finds this machine without any address in its URL.
//
//   node model-server/tunnel.mjs
//
// PULSE_NAME      name in the list (default: this computer's hostname); a restart replaces the old address
// ENDPOINTS_TOKEN write token of the registry (or put it in ~/.config/pulse-coach/endpoints-token)
// Ctrl+C stops the tunnel and removes this entry, so the app moves on to the next server in the list.
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir, hostname } from "node:os";
import { join } from "node:path";

const REGISTRY = "https://pulse-coach-demo.vercel.app/api/endpoints";
const NAME = process.env.PULSE_NAME ?? hostname();
const TOKEN_FILE = join(homedir(), ".config/pulse-coach/endpoints-token");
const TOKEN = process.env.ENDPOINTS_TOKEN ?? (existsSync(TOKEN_FILE) ? readFileSync(TOKEN_FILE, "utf8").trim() : "");
const local = join(homedir(), ".local/bin/cloudflared");
const CLOUDFLARED = process.env.CLOUDFLARED ?? (existsSync(local) ? local : "cloudflared");
const METRICS = "127.0.0.1:20299";
const say = (s) => console.log(`\n=== ${s}\n`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function registry(body) {
  const r = await fetch(REGISTRY, {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${TOKEN}` }, body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`registry answered ${r.status}`);
  return (await r.json()).endpoints.map((e, i) => `${i + 1}. ${e.name}  ${e.url}`).join("\n");
}

const cf = spawn(CLOUDFLARED, ["tunnel", "--no-autoupdate", "--metrics", METRICS, "--url", "http://127.0.0.1:8095"], { stdio: ["ignore", "ignore", "pipe"] });
cf.stderr.on("data", (d) => { if (/\bERR\b/.test(String(d))) process.stderr.write(d); });
let registered = false, stopping = false;
cf.on("exit", (c) => setTimeout(() => { if (!stopping) { say(`Tunnel stopped (code ${c}). Start this script again.`); process.exit(1); } }, 500));
process.on("SIGINT", async () => {
  stopping = true; cf.kill();
  if (registered) { try { await registry({ action: "remove", name: NAME }); say(`Removed "${NAME}" from the list.`); } catch { /* offline */ } }
  process.exit(0);
});

let host = null;
for (let i = 0; i < 60 && !host; i++) {
  await sleep(1000);
  try { host = (await (await fetch(`http://${METRICS}/quicktunnel`)).json()).hostname || null; } catch { /* starting */ }
}
if (!host) { console.error("No tunnel address after 60 s."); cf.kill(); process.exit(1); }
const url = `https://${host}`;
say(`Tunnel ${url}, checking the model …`);

let id = null;
for (let i = 0; i < 40 && !id; i++) {
  try { const r = await fetch(`${url}/v1/models`, { signal: AbortSignal.timeout(5000) }); if (r.ok) id = (await r.json())?.data?.[0]?.id; } catch { /* DNS not ready yet */ }
  if (!id) await sleep(1000);
}
say(id ? `Model answers through the tunnel: ${id}` : "Model does not answer yet (are llama-server and gateway.mjs running?)");

if (!TOKEN) say(`No registry token. Add this address by hand at https://pulse-coach-demo.vercel.app/endpoints :\n${url}`);
else {
  try { say(`Registered as "${NAME}". List now:\n${await registry({ action: "upsert", name: NAME, url })}`); registered = true; }
  catch (e) { say(`Could not register (${e.message}). Add by hand at https://pulse-coach-demo.vercel.app/endpoints :\n${url}`); }
}
say("Keep this terminal open. Ctrl+C stops the tunnel and removes this entry.");
