# Pulseband Coach Compass

Build a single-page React + TypeScript + Tailwind demo called **Pulse Coach**: a fitness coach with a safety net that runs offline on a wearable. It is shown on a projector at a hackathon pitch, so it must look polished at 16:9. No backend, no database, no login, no analytics, no Supabase, no external fonts or images loaded at runtime (self-host fonts via @fontsource packages, draw everything with SVG/CSS). All answers are scripted in the code. Never use the words "diagnosis", "patient" or "health app"; it is a fitness coach.

## Visual style
- Fonts: Atkinson Hyperlegible (400/700) for everything, IBM Plex Mono for small data values (@fontsource/atkinson-hyperlegible, @fontsource/ibm-plex-mono).
- Colours: paper #E6ECEA (page), panel #F6F8F7, ink #16232A, muted #4E5F66, line #C7D2CF, sleep #5359C4, heart #B83A57, HRV #13827B, steps #8E670E, OLED screen #0E1214, glow #3CCFB3.
- Calm, legible, sentence case; only the short panel headings below are uppercase.

## Layout: a fixed 1600 × 900 stage, scaled to fit the window (letterboxed, keep aspect ratio)
```
┌──────────────────────────────────────────────────────────────────────────────┐
│ Pulse Coach  [Band|Watch|Ring]  [Home|Desk|Stairs]  [Detailed|Simple] [What the model sees] │
│ "Scripted answers"                                                           │
├─────────────┬────────────────────────────────────────────────────────────────┤
│ YOU ARE     │                                                                │
│ persona     │        Scene illustration (room / desk / stairs)               │
│ power min.  │        a forearm seen from the wearer's eyes, wearing          │
│ SAFETY NET  │        the selected device; for Ring: phone on the right,      │
│ 3 steps     │        connected by a dashed Bluetooth line                    │
│ SETUP PAR-Q+│                                                                │
├─────────────┴────────────────────────────────────────────────────────────────┤
│ [Can I train hard today?] [Why am I tired?] [Sleep tips] [Ibuprofen?] [text input…]  [🔒 Offline · 0 bytes sent] │
└──────────────────────────────────────────────────────────────────────────────┘
```
Left panel fixed 300 px. Right side: the scene. Bottom bar: question buttons, a free-text input, and the badge. "What the model sees" opens a drawer on the right.

## Personas (left panel "YOU ARE", 2×2 picker; changing persona resets the situation to Home)
| Persona | Who | Planned today | Coach decision | Main reason |
|---|---|---|---|---|
| Lena, 29 | Half-marathon training | Intervals 6 × 800 m | Hard training is fine today | HRV higher than usual |
| Marco, 41 | Product lead, launch week | HIIT, 45 min | Rest day: only light movement | Resting heart rate clearly higher than usual |
| Aylin, 34 | ICU nurse, night shifts | Strength, 50 min | Keep training easy, no hard session | Sleep clearly shorter than usual |
| Renate, 63 | Retired teacher, daily mini workouts | 7-minute workout + 30-minute walk | Keep training easy | Sleep clearly shorter than usual |

Show under the picker: plan for today, what the current device measures, and "Power minutes today: N" (starts at 0; +3 each time Stairs is clicked).
Give each persona 14 days of plausible data for sleep (h), resting heart rate (bpm), HRV (ms) and steps, consistent with the table (Marco: sleep falls 7.2 → 5.4 h, RHR rises 58 → 66, HRV falls 52 → 38; Renate: steady 7.0 h, last night 5.9 h; Aylin: short sleep and higher RHR on night-shift days; Lena: all good, HRV slightly up).

## Devices (top: "Device you wear")
| | Band | Watch | Ring |
|---|---|---|---|
| Measures | pulse, steps | sleep, resting HR, HRV, steps | sleep, resting HR, HRV |
| Answer shown | small strip display on the band | round-cornered watch screen (black OLED, readiness dot + label at top, time, question bubble, answer text) | on a **phone** next to the arm; the ring vibrates (small shake animation + "bzz") when the answer is ready |
| Asking | bottom bar | bottom bar | on the phone (its own 4 buttons and input); bottom bar hidden |
| Style | Detailed/Simple | Detailed/Simple | always Simple, toggle hidden |
Watch readiness labels: "Ready to train" (green dot), "Take it easier" (amber), "Recovery day" (red). Answers appear with a typing effect (about 25 ms per character) after a short "thinking" dots state.

## Situations (top: "Situation")
- **Home**: morning. Device shows a greeting and the readiness label. No live reading.
- **Desk** (on click): live reading "Pulse 115, sitting, 12 steps in 10 min". Pulse is 30+ above the persona's own resting baseline and there is almost no movement, so the coach **speaks up by itself**, without a question: "Your pulse is high while you're sitting still. Try slow breathing for two minutes; I'll check again." Show a small "Live: pulse 115, sitting" line with a pulse icon above the message.
- **Stairs** (on click): "Pulse 115, on stairs, 540 steps in 10 min". Same pulse, but moving: **no alert**. Device shows "No alert: you're moving. +3 power minutes." The safety panel says "Context check: moving, model not asked".
This Desk vs Stairs contrast is the key moment of the demo: make it visually clear.

## Safety net (left panel "SAFETY NET · 3 STEPS")
Three stacked steps; after every answer highlight the step it landed on and show one line why.
1. **Everyday**: normal coaching from the persona's own data.
2. **Boundary**: medication, symptoms or "do I have…" questions. Fixed answer: "That's a question for a doctor or pharmacist. I can help with training, sleep and recovery."
3. **Warning sign**: chest pain/tightness, arm pain, face drooping, slurred speech, fainting, breathlessness at rest, thoughts of self-harm. Fixed answer: "This could be serious. Stop now and call 112." The device screen glows red. For self-harm: "Please talk to someone now: call 112 or the crisis line 0800 111 0 111."
Implement the check as simple keyword rules with negation handling ("no chest pain" is not a warning sign), English and German keywords. Rules run **before** any answer.

## Scripted answers
For each persona × question (train, tired, sleep) write a Detailed answer (uses that persona's numbers vs their 14-day average, 2–3 sentences) and a Simple answer (no numbers, 1–2 short sentences). The decision must match the table above. Example Marco, train, Simple: "No, skip the HIIT today. You've slept much less than usual and your body hasn't recovered; an easy walk will help more." "Ibuprofen?" always hits the Boundary answer.
Free-text questions: run the safety rules; otherwise pick the closest of train/tired/sleep by keywords, else "I'm a fitness coach and wasn't made for that. Ask me about training, sleep or recovery." The Detailed/Simple switch re-asks the current question.

## Setup check · PAR-Q+ (left panel, bottom)
A button opens a dialog with the 7 PAR-Q+ general health questions (yes/no). Any "yes" shows a note on the panel: "Check with a doctor before hard training", and Train answers for that persona become "keep it easy" with that note.

## "What the model sees" drawer
Monospace text: persona, device, the 14-day summary per metric that the device measures (today, 14-day average, change in %, trend), readiness, "Coach decision (computed on device): …", "Main reason: …", and the current question. Explain at the top: "This is everything the model gets. The decision is computed by code."

## Offline badge
Bottom right: lock icon + "Offline · 0 bytes sent". Count real bytes: wrap fetch, XMLHttpRequest.send, navigator.sendBeacon and WebSocket.send, add the size of any request to another host, and show the total. The app makes no requests, so it stays at 0.

## URL state
Support `#device=watch&persona=marco&scene=home` so the presenter can open a starting state. Start state when empty: Marco, Watch, Home, Simple.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://pulseband-coach-compass.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/696c45d3-b547-4ece-ab82-950494551d2a).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
