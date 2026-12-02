// Model endpoint registry for the Pulse Coach demo.
//   GET  /api/endpoints  -> { endpoints: [{ name, url, updatedAt }], updatedAt }   (public; the app tries them top to bottom)
//   POST /api/endpoints  (Authorization: Bearer <ENDPOINTS_TOKEN>)
//        { action: "upsert", name, url }   replace the url of this name, or append it at the end
//        { action: "remove", name }
//        { action: "move", name, by: -1 | 1 }   one place up or down (by name, so a stale page cannot overwrite urls)
//        { action: "set", endpoints: [{ name, url }] }   replace the whole list (order = priority)
// Stored as one private JSON file in Vercel Blob.
import { get, put } from "@vercel/blob";

const FILE = "endpoints.json";
const MAX = 10;

const cors = (res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("Cache-Control", "no-store");
};

async function load() {
  const r = await get(FILE, { access: "private", useCache: false }).catch(() => null);
  if (!r || r.statusCode !== 200) return { endpoints: [], updatedAt: null };
  try { return JSON.parse(await new Response(r.stream).text()); } catch { return { endpoints: [], updatedAt: null }; }
}

async function save(endpoints) {
  const data = { endpoints, updatedAt: new Date().toISOString() };
  await put(FILE, JSON.stringify(data, null, 2), {
    access: "private", allowOverwrite: true, addRandomSuffix: false, contentType: "application/json", cacheControlMaxAge: 60,
  });
  return data;
}

function clean(e) {
  const name = String(e?.name ?? "").trim().slice(0, 40);
  let url = String(e?.url ?? "").trim().replace(/\/+$/, "");
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" && u.hostname !== "127.0.0.1" && u.hostname !== "localhost") return null;
    url = u.origin + u.pathname.replace(/\/+$/, "");
  } catch { return null; }
  return name ? { name, url } : null;
}

export default async function handler(req, res) {
  cors(res);
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method === "GET") return res.status(200).json(await load());
  if (req.method !== "POST") return res.status(405).json({ error: "GET or POST" });

  const token = process.env.ENDPOINTS_TOKEN;
  if (!token || req.headers.authorization !== `Bearer ${token}`) return res.status(401).json({ error: "wrong or missing token" });

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body ?? {});
  const now = new Date().toISOString();
  const list = (await load()).endpoints ?? [];

  if (body.action === "upsert") {
    const e = clean(body);
    if (!e) return res.status(400).json({ error: "need name and an https url" });
    const i = list.findIndex((x) => x.name === e.name);
    if (i >= 0) list[i] = { ...e, updatedAt: now };
    else if (list.length < MAX) list.push({ ...e, updatedAt: now });
    else return res.status(400).json({ error: `at most ${MAX} endpoints` });
    return res.status(200).json(await save(list));
  }
  if (body.action === "remove") {
    return res.status(200).json(await save(list.filter((x) => x.name !== String(body.name ?? ""))));
  }
  if (body.action === "move") {
    const i = list.findIndex((x) => x.name === String(body.name ?? ""));
    const j = i + (Number(body.by) < 0 ? -1 : 1);
    if (i < 0 || j < 0 || j >= list.length) return res.status(200).json({ endpoints: list });
    [list[i], list[j]] = [list[j], list[i]];
    return res.status(200).json(await save(list));
  }
  if (body.action === "set") {
    const next = (Array.isArray(body.endpoints) ? body.endpoints : []).map(clean);
    if (next.some((e) => !e)) return res.status(400).json({ error: "every entry needs a name and an https url" });
    if (next.length > MAX) return res.status(400).json({ error: `at most ${MAX} endpoints` });
    const old = Object.fromEntries(list.map((x) => [x.name + " " + x.url, x.updatedAt]));
    return res.status(200).json(await save(next.map((e) => ({ ...e, updatedAt: old[e.name + " " + e.url] ?? now }))));
  }
  return res.status(400).json({ error: "action must be upsert, remove, move or set" });
}
