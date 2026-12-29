# Review analysis: comparison report

December 29, 2026. Scores from `npm run eval -- --version=A|B|C --split=test`; per-review results are in `evals/results/`. Versions and test plan: [ANALYSIS_PLAN.md](ANALYSIS_PLAN.md).

## Results

All three versions were scored on the same 30 labeled test reviews. A uses keyword rules, B sends a basic prompt to a local `llama3.2:3b` through Ollama, and C sends the same prompt with 5 worked examples.

| Metric | A (rules) | B (basic) | C (improved) |
| --- | --- | --- | --- |
| Aspect accuracy (150 review × aspect pairs) | **0.873** | 0.853 | 0.853 |
| Aspect macro F1 | 0.590 | **0.769** | 0.665 |
| Aspect opinions found (of 39) | 20 | 30 | **32** |
| Opinions invented on unmentioned aspects | **0** | 9 | 15 |
| Spoiler precision / recall / F1 | 1.00 / 0.40 / 0.57 | 1.00 / 0.60 / **0.75** | 1.00 / 0.60 / **0.75** |
| Mismatch precision / recall / F1 | 0.50 / 0.50 / **0.50** | 0.18 / 0.75 / 0.29 | 0.33 / 0.25 / 0.29 |
| Valid responses / valid quotes | **1.00 / 1.00** | 0.97 / 0.97 | **1.00 / 1.00** |
| Reviews needing a retry | **0** | 6 | 1 |
| Latency, mean / p95 | **0.20 ms / 0.53 ms** | 21.7 s / 39.7 s | 12.5 s / 14.8 s |

Bold marks the best value in each row. Each model run started with one untimed warm-up call, so loading the model is not counted. What the numbers say about each version:

- **A (rules)**: instant, never fails, never invents an opinion. But it misses half the real opinions (20 of 39) and 3 of 5 spoilers.
- **B (basic)**: best aspect macro F1 (0.77), finding 30 opinions while inventing fewer than C. But 14 of its 17 mismatch flags are wrong, 6 reviews needed a retry, one failed, and it is the slowest (about 22 s).
- **C (improved)**: finds the most opinions (32), never fails, needed one retry, and is the fastest model version (about 12 s). But it invents the most opinions (15) and misses 3 of 4 mismatches.

With only 5 spoilers and 4 mismatches in the test split, and C changing 2 of 30 answers between two runs, differences of one or two reviews are within noise.

## Failures of each version

**A (rules): misses what its word lists don’t contain.**

- **Aspects**: 19 opinions missed, all 3 `mixed` ones included, none invented. “Confident, patient work” (test-19) has no listed opinion word.
- **Spoilers and mismatch**: 3 of 5 spoilers missed for lack of a spoiler phrase (test-29: “She leaves him, burns the letters”). Sarcasm counts as praise (test-09: “Sure, it’s a masterpiece”).

**B (basic): doesn’t follow the rules it is given.**

- **Mismatch**: 14 false alarms, 6 at ratings 4 to 7, which the prompt says never count (test-14, rating 5: “a film about a baker who moves to Lisbon”).
- **Aspects and failures**: 9 opinions invented, 6 missed (mostly script and pacing). 6 reviews needed a retry, and one still failed after an invented directing quote twice (test-29).

**C (improved): over-applies its examples.**

- **Aspects**: 15 opinions invented (7 plot, 6 directing). For test-09 it quoted “if you enjoy watching paint dry” as a negative opinion on three aspects.
- **Mismatch and spoilers**: 3 of 4 mismatches missed, mostly praise with a low rating (test-05, test-23), and 2 of 5 spoilers, including the indirect death in test-07 (“buried that morning”). Its answers on test-04 and test-29 changed between two runs.

## Where the versions differ, and why

| Review (test id, rating) | A | B | C | Cause of the difference |
| --- | --- | --- | --- | --- |
| “An absolute joy from start to finish. The songs are still stuck in my head” (05, 2) | Music and mismatch missed | Correct | Mismatch missed | “joy” and “songs” are not on A’s lists; a model understands them |
| “the whole town is a simulation and the mayor built it to hide his dead son” (17, 4) | Spoiler missed | Spoiler caught, false mismatch | Correct | No spoiler phrase for A; B ignores the 4 to 7 rating rule, C learned it from an example |
| “She leaves him, burns the letters and takes the train alone” (29, 9) | Plot, spoiler missed | Failed | Spoiler caught on one run, missed on the other | No spoiler phrase for A; B invented a directing quote twice; C never fails here, but its spoiler answer is borderline and varies between runs |
| “Bold direction in the action scenes, but the quiet moments are handled with no confidence” (21, 6) | Directing missed | False mismatch | Plot invented, directing not `mixed` | No listed words for A; C over-applies its plot examples |

## Decision

We would put **version C** in production. It never failed, needed 1 retry against B’s 6, is the fastest model version, and raises far fewer false mismatch alarms than B (2 against 14). It runs in the background after the review is saved ([ADR-0004](adr/0004-review-analysis.md)), so its 12 s never delays a user. Next we would cut its invented plot and directing opinions, tuning on dev only.

We would choose another version under these conditions:

- **A**, if there is no machine to run the model, or reviews arrive faster than one every 12 s. A answers in under a millisecond and never invents an opinion.
- **B**, if the per-aspect breakdown matters most (best macro F1, 0.77) and its retries and slower answers are acceptable. Its mismatch flag would have to be fixed first, for example by computing it in code from the rating and the model’s overall tone.
