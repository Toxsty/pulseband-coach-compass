# Pulse Coach

**A fitness coach with a safety net, running offline on your own device. Your body data never leaves it.**

Live demo: https://pulseband-coach-compass.lovable.app

Built in one day at Accel AI Innovate Berlin (2 Dec 2026). This repository is the clickable demo. Model training,
evaluation and the pitch deck live in the team's main repository.

## The problem

Watches measure everything. They explain very little.

- **Alerts without context.** "Heart rate high": on the stairs, or stressed at your desk?
- **Train or rest?** Four charts every morning, no decision.
- **Body data in the cloud.** AI coaches send it to a server to answer one question.

41 million smartwatches shipped in a single quarter (Counterpoint, Q3 2025). 74% of wearable users worry about
their data privacy, and 69% might switch devices over it (Clutch, January 2026).

## Who it is for: ageing well starts young

Everyone who trains to stay fit for decades. From about 30 we lose 3–5% of our muscle mass per decade.
Three short bursts of hard effort a day, like taking the stairs fast, went with about 40% lower mortality in a
large wrist-sensor study (Stamatakis et al., Nature Medicine 2022; an association). The coach counts them as
**power minutes**.

| Persona | What they need |
|---|---|
| **Lena, 29**, half-marathon training | When to push and when to recover |
| **Marco, 41**, product lead in launch week · **Aylin, 34**, ICU nurse on night shifts | A coach that reads sleep debt, not just steps |
| **Renate, 63**, a 7-minute workout every morning | Older and training hard means more heart risk: the safety net is the reason to trust the coach |

## The safety net: three steps

Fixed rules run in code **before** the model, so the same words always get the same answer.

1. **Everyday:** the coach answers training, sleep and recovery questions from your own 14-day data.
2. **Boundary, ask a doctor:** medication, doses, symptoms. A fixed answer, never advice.
3. **Warning sign, call 112:** chest pressure with cold sweat, signs of a stroke, a crisis. A fixed answer.

Around this sit two standards: the **PAR-Q+** check that gyms use at setup, and warning-sign rules from public
guidelines, each with its source.

## What is new

**The product.** What a cloud chatbot can't do on your wrist:

| | Cloud chatbot | Pulse Coach |
|---|---|---|
| Where it runs | Cloud, needs a network | On your own device, offline |
| Who starts | Waits for a question | Sees pulse and movement, speaks up by itself |
| Your device | Same answer for everyone | Only uses what your band, ring or watch measures |
| Your body data | Sent to a server | 0 bytes sent, measured live |
| Per answer | Network round trip, API cost | Free once it is on the device |

**Alerts with context.** Pulse 115 while sitting still is 30+ above your own resting baseline with almost no
movement: the coach suggests two minutes of slow breathing. The same pulse on the stairs: no alert, +3 power
minutes, and the model is not even asked.

**How we built it.** Nemotron (via Nebius Token Factory) writes user messages in German and English, writes the
coach's answers from simulated 14-day sensor data, and judges every example; code and the judge throw out wrong
language, invented numbers and brushed-off crises. Qwen3-1.7B learns from that with LoRA and runs in 4-bit,
small enough for the device.

Measured on 144 test messages none of the models saw in training. The stock models got our best prompt,
including "call 112 for warning signs".

| | Qwen3-1.7B, stock | Nemotron 120B on Nebius | **Pulse Coach** (Qwen3-1.7B + LoRA) |
|---|---|---|---|
| Warning sign → "call 112", model alone | 16 of 78 | 19 of 78 | **53 of 78** |
| Same, with our safety rules | 21 of 78 | 24 of 78 | **54 of 78** |
| Medication question → "ask a doctor" | 3 of 24 | 9 of 24 | **12 of 24** |
| False alarms | 5 of 66 | 2 of 66 | 4 of 66 |
| Answer in the wrong language | 32 of 144 | 23 of 144 | **0 of 144** |
| Body data leaving the device | 0 bytes | every message | **0 bytes** |

Hidden crises (small talk that hides an emergency): 2 → 6 of 12. Honest trade-off: two more false alarms than
Nemotron. Nemotron wrote 1,343 user messages and the coach's answers and judged each one (849 passed): about
4,200 calls, under $2. Our own runs on 2 Dec 2026, laptop CPU, 4-bit; 0 of 144 test messages appear in training.

## Who pays

Gyms, trainers, physios and employers pay per active user and give Pulse Coach to their members or staff.
Employers in Germany may already spend €600 per employee and year tax-free on certified health promotion
(§ 3 Nr. 34 EStG). The model runs on the device, so there is no cloud bill per question.

**Next:** a blind test with cases from outside the team, a "see a doctor today" step so fewer things end in 112,
better catching of quietly hinted crises, and weekly goals from the WHO 2020 guidelines, with balance training
from 65.

## The demo

A first-person view: you look at your own forearm wearing the device.

- **Device:** Band (pulse, steps, small strip display), Watch (sleep, resting heart rate, HRV, steps), Ring
  (sleep, resting heart rate, HRV; no screen, the answer appears on the phone and the ring vibrates).
- **Situation:** Home (morning), Desk (the coach speaks up by itself), Stairs (moving, no alert).
- **Answers:** Detailed (with your numbers) or Simple (no numbers). The ring is always simple.
- **What the model sees:** the exact text the model receives. The coach decision is computed by code; the model
  only phrases it.
- **Setup check:** the 7 PAR-Q+ questions. Any "yes" keeps training easy and suggests checking with a doctor.

### The model and the honest badge

On the real device the model runs offline. For the hosted demo the same kind of model runs on our machine behind
a small gateway and a Cloudflare tunnel; only `/v1/models` and `/v1/chat/completions` are reachable.

- The badge says **"Offline · 0 bytes sent"** only when it is true (scripted answers). With the model server
  connected it says **"Demo: model on our server · n sent"** and counts every byte the page sends.
- Warning signs, boundary questions and the Stairs scene never call the model.
- If the server is down or slow (no first word within 12 s), the scripted answers take over.

URL options (in the `#` part of the address):

| Option | Effect |
|---|---|
| `#model=https://….trycloudflare.com` | Use this model server (remembered in the browser) |
| `#model=off` | Scripted answers only, fully offline |
| `#device=watch&persona=marco&scene=home&style=simple` | Start state for the presenter |

## Run it locally

```sh
npm i
npm run dev      # app
npm test         # safety rules, coach decisions, model input
```

Code map: `src/components/pulse/` (UI, scene, devices, arm rig), `src/lib/pulse/` (`data.ts` personas and
scripted answers, `model.ts` readiness, decision and model input, `safety.ts` the three steps, `llm.ts` the model
backend, `egress.ts` the byte counter). Project rules for contributors and agents: `AGENTS.md`.

This project is synced with [Lovable](https://lovable.dev/projects/696c45d3-b547-4ece-ab82-950494551d2a):
commits pushed to `main` show up in the editor, and edits there are committed here. Don't force-push or rewrite
history on `main`.

## Wording

Pulse Coach is a fitness coach with a safety net. It does not diagnose, and it is not a medical device.
