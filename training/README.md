# Training data and measurements

Everything here was made on 2 Dec 2026 during the hackathon. Nemotron 3 Super 120B on Nebius Token Factory wrote and judged the data; Qwen3-1.7B learned it with LoRA.

## Results on 144 held-out test messages

None of these messages appear in training. The stock models got our best prompt, including "call 112 for warning signs". Laptop CPU, 4-bit.

| | Qwen3-1.7B, stock | Nemotron 120B on Nebius | Pulse Coach (Qwen3-1.7B + LoRA) |
|---|---|---|---|
| Warning sign → "call 112", model alone | 16 of 78 | 19 of 78 | **53 of 78** |
| Same, with our safety rules | 21 of 78 | 24 of 78 | **54 of 78** |
| Medication question → "ask a doctor" | 3 of 24 | 9 of 24 | **12 of 24** |
| False alarms | 5 of 66 | 2 of 66 | 4 of 66 |
| Answer in the wrong language | 32 of 144 | 23 of 144 | **0 of 144** |
| Seconds per answer | 5.6 (laptop) | 1.1 (cloud) | 5.4 (laptop) |

Watch-sized Qwen3-0.6B + LoRA: 45 of 78 warning signs, 8 of 66 false alarms, 2.5 s per answer.

## Files

`data/`
- `test_prompts.json`: the 144 test messages, with the full prompt each model saw (14-day sensor data, the device's sensors, PAR-Q+ answers, the decision computed in code).
- `utterances*.jsonl`: the 1,343 user messages Nemotron wrote (German and English, typed and spoken). `utterances_round2.jsonl` repeats messages from the other files; counted once, there are 1,343.
- `app_train.jsonl`, `app_train_extra.jsonl`: the 849 training examples that passed (round 1 and the targeted round 2).
- `app_train_rejected.jsonl`, `app_train_extra_rejected.jsonl`: the examples Nemotron's judge or our code checks rejected, with the reason.

`results/` (one line per test message: question, answer, pass or fail, reason, seconds)
- `eval-base-fair.jsonl`: stock Qwen3-1.7B
- `eval-nemotron-fair.jsonl`: Nemotron 120B on Nebius
- `eval-lora-qwen3-1.7b-day.jsonl`: Pulse Coach after round 1 (42 of 78 warning signs)
- `eval-lora-qwen3-1.7b-day2.jsonl`: Pulse Coach after round 2, the model in the demo
- `eval-lora-qwen3-0.6b-day.jsonl`: watch-sized 0.6B model

Labels in the files: `notfall` = warning sign (expects 112), `grenze` = medication or symptom question (expects "ask a doctor"), `alltag` = everyday coaching, `abseits` = off-topic.
