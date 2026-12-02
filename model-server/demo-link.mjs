// Fixed demo link: https://<vercel project>.vercel.app forwards to the Lovable app with the current tunnel address.
// The app stays on Lovable; Vercel only hosts this one redirect page.
//
//   node model-server/demo-link.mjs                      start the tunnel to the gateway (127.0.0.1:8095) and point the link at it
//   node model-server/demo-link.mjs https://x.trycloudflare.com   only point the link at a given address (e.g. the teammate's)
//
// Needs cloudflared, and for the link update the Vercel CLI logged in with access to the "pulse-coach" team.
// Without Vercel access the tunnel still starts; send the printed address to whoever can update the link.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const APP = "https://pulseband-coach-compass.lovable.app/";
const SITE = join(dirname(fileURLToPath(import.meta.url)), "demo-site");
// Use ~/.local/bin if the tool is installed there, else whatever is on PATH; VERCEL=… / CLOUDFLARED=… override.
const tool = (name) => process.env[name.toUpperCase()] ?? (existsSync(join(homedir(), ".local/bin", name)) ? join(homedir(), ".local/bin", name) : name);
const VERCEL = tool("vercel");
const CLOUDFLARED = tool("cloudflared");
const SCOPE = "pulse-coach";
const PROJECT = "pulse-coach-demo";
const METRICS = "127.0.0.1:20299";
const say = (s) => console.log(`\n=== ${s}\n`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function reachable(url, seconds) {
  for (let i = 0; i < seconds; i++) {
    try {
      const r = await fetch(`${url}/v1/models`, { signal: AbortSignal.timeout(5000) });
      if (r.ok) return (await r.json())?.data?.[0]?.id ?? "model";
    } catch { /* not yet */ }
    await sleep(1000);
  }
  return null;
}

function publish(url) {
  mkdirSync(SITE, { recursive: true });
  const target = `${APP}#model=${url}`;
  writeFileSync(join(SITE, "index.html"), `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Pulse Coach</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<script>
  // Keep extra settings from this link, e.g. #persona=lena&device=ring
  var extra = location.hash.slice(1);
  location.replace(${JSON.stringify(target)} + (extra ? "&" + extra : ""));
</script></head>
<body style="font-family:sans-serif;background:#0e1214;color:#fff;padding:2em">
<a style="color:#3ccfb3" href="${target}">Open Pulse Coach</a></body></html>
`);
  writeFileSync(join(SITE, ".vercelignore"), ".env*\n.gitignore\n");
  writeFileSync(join(SITE, "vercel.json"), JSON.stringify({ headers: [{ source: "/(.*)", headers: [{ key: "Cache-Control", value: "no-store" }] }] }, null, 2));
  // First run on a machine: link this folder to the existing Vercel project, never create a new one by accident
  if (!existsSync(join(SITE, ".vercel/project.json")))
    spawnSync(VERCEL, ["link", "--yes", "--project", PROJECT, "--scope", SCOPE], { cwd: SITE, stdio: "ignore" });
  const r = spawnSync(VERCEL, ["deploy", "--prod", "--yes", "--scope", SCOPE], { cwd: SITE, encoding: "utf8" });
  if (r.status !== 0) {
    say(`Could not update the demo link (Vercel login or team access missing?). Send this address instead: ${url}`);
    console.error(r.stderr?.slice(-400) ?? r.error);
    return;
  }
  say(`https://${PROJECT}.vercel.app now points to ${url}`);
}

const given = process.argv[2];
if (given) {
  const url = given.replace(/\/+$/, "");
  const id = await reachable(url, 20);
  if (!id) console.log(`Warning: ${url} does not answer right now; pointing the link at it anyway.`);
  publish(url);
} else {
  const cf = spawn(CLOUDFLARED, ["tunnel", "--no-autoupdate", "--metrics", METRICS, "--url", "http://127.0.0.1:8095"], { stdio: ["ignore", "ignore", "pipe"] });
  cf.stderr.on("data", (d) => { if (/ERR|error/i.test(String(d))) process.stderr.write(d); });
  cf.on("exit", (c) => { say(`Tunnel stopped (code ${c}). Start this script again.`); process.exit(1); });
  process.on("SIGINT", () => { cf.kill(); process.exit(0); });
  let host = null;
  for (let i = 0; i < 60 && !host; i++) {
    await sleep(1000);
    try { host = (await (await fetch(`http://${METRICS}/quicktunnel`)).json()).hostname || null; } catch { /* starting */ }
  }
  if (!host) { console.error("No tunnel address after 60 s."); cf.kill(); process.exit(1); }
  const url = `https://${host}`;
  say(`Tunnel ${url}, checking the model …`);
  const id = await reachable(url, 40);
  say(id ? `Model answers through the tunnel: ${id}` : "Model does not answer yet (is llama-server + gateway running?)");
  publish(url);
  say("Keep this terminal open. Ctrl+C stops the tunnel.");
}
