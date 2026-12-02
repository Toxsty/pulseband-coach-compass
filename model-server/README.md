# Model server for the hosted demo

The published demo calls an OpenAI-compatible model server over a Cloudflare tunnel. On the real device the model
runs offline; this is only for showing it in a browser.

```
browser ──https──▶ Cloudflare tunnel ──▶ gateway.mjs :8095 ──▶ llama-server :8093 (127.0.0.1 only)
```

The tunnel must point at the **gateway**, never at llama-server directly. The gateway passes only
`GET /v1/models` and `POST /v1/chat/completions` (known fields only, `max_tokens` capped at 400, thinking off)
and adds CORS. Everything else (`/props`, `/slots`, `/completion`, …) gets 404.

## Start (three terminals)

```sh
# 1. Model, reachable only on this machine. --alias is the name the demo shows.
llama-server -m qwen3-1.7b-pulsecoach-q4_k_m.gguf --alias Qwen3-1.7B-PulseCoach \
  --host 127.0.0.1 --port 8093 -c 8192 -np 2 --jinja

# 2. Gateway (Node 18+, no dependencies)
node model-server/gateway.mjs                      # UPSTREAM=http://127.0.0.1:<port> if not 8093

# 3. Tunnel to the gateway; prints a https://….trycloudflare.com address
cloudflared tunnel --no-autoupdate --url http://127.0.0.1:8095
```

Check: `curl https://….trycloudflare.com/v1/models` shows the model name, and `…/props` returns 404.

## Point the demo at it

A quick tunnel gets a new address on every start. Open the demo once with

```
https://pulseband-coach-compass.lovable.app/#model=https://….trycloudflare.com
```

The browser remembers it. `#model=off` switches to scripted answers. If the server is down or gives no first
word within 12 s, the demo falls back to scripted answers by itself.

Environment variables: `UPSTREAM` (default `http://127.0.0.1:8093`), `PORT` (default `8095`),
`ALLOWED_ORIGIN` (default `*`; set to `https://pulseband-coach-compass.lovable.app` to allow only the demo).

## Model registry: no tunnel address in the app URL

The app reads an ordered list of model servers from `https://pulse-coach-demo.vercel.app/api/endpoints`
(address fixed in `src/lib/pulse/llm.ts`) and uses the first one from the top that answers. If a request fails,
it moves on to the next; every 60 s it checks again from the top. `#model=<url>` still works as a test override.

- UI: `https://pulse-coach-demo.vercel.app/endpoints` (add, reorder, remove; changes need the token)
- API: `GET /api/endpoints`; `POST` with `Authorization: Bearer <ENDPOINTS_TOKEN>` and
  `{action: "upsert", name, url}`, `{action: "remove", name}` or `{action: "set", endpoints: [...]}`
- Code: `model-server/registry/` (Vercel function + Blob storage, project `pulse-coach-demo` in team `pulse-coach`)

Instead of step 3, start the tunnel with

```sh
node model-server/tunnel.mjs            # PULSE_NAME=… to choose the name in the list (default: hostname)
```

It starts the tunnel to the gateway, checks the model and registers the address (a restart replaces the old
one under the same name). Ctrl+C removes the entry. The token comes from `ENDPOINTS_TOKEN` or
`~/.config/pulse-coach/endpoints-token`; without it the script prints the address to add in the UI.
