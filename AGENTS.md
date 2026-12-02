<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Pulse Coach rules
- No backend, external fonts or images. The only network call allowed is the optional real model (src/lib/pulse/llm.ts, OpenAI-compatible, URL via #model= / localStorage / default); scripted answers stay the fallback and #model=off forces them. The badge must stay truthful (egress.ts counts bytes).
- All answers are scripted in src/lib/pulse/data.ts; coach decisions are computed in code, never by a model; the model only phrases answers and receives exactly the drawer text (SYSTEM = first 6 lines, USER = the rest).
- Safety keyword rules (src/lib/pulse/safety.ts) run before any answer; tests in src/test/safety.test.ts.
- The UI fills the window at any aspect ratio; floating controls zoom with a ui factor (min(w/1600,h/900), clamped) and are designed in 1600×900 pixels.
- Scene backdrop covers the window (blurred); arm + device are one rig in src/components/pulse/Rig.tsx (local coords, wrist at 0,0), placed and scaled per device in PulseCoach.tsx; controls float above using FLOAT.
- Colours are CSS variables (--pc-*) with a .dark override in src/styles.css; use tokens like bg-raised/text-on-accent, not bg-white or hex, so dark mode keeps working. Device screens stay bg-oled in both themes.
- Readiness, decision and the drawer's model input are computed in src/lib/pulse/model.ts per persona AND device; scripted train answers must match that level (tests in src/test/model.test.ts).
