# Review analysis: versions and test plan

Plan for Assignment 2. API behavior is in [API_SPEC.md](API_SPEC.md); the background-analysis decision is in [ADR-0004](adr/0004-review-analysis.md).

## Goal

Every time a review is created or edited, analyze its text and store:

- **Aspects**: acting, plot, directing, cinematography, music. Each is `positive`, `negative`, `mixed` or `not_mentioned`, with a supporting quote from the review.
- **Spoiler**: whether a major plot detail is revealed, with a one-sentence reason.
- **Mismatch**: whether the rating contradicts the text.

Three versions do this behind one interface. We build, test and score each one before starting the next, then choose one for production.

## The versions

| Version | `ANALYZER` | How it works | Status |
|---|---|---|---|
| **A** | `rules` | Keyword lists and rules in code, no LLM. The baseline | built |
| **B** | `basic` | One model call, basic prompt, JSON schema, no examples | built |
| **C** | `improved` | The same call as B, plus few-shot examples | built |

B and C use the same model and settings, so any difference between them comes from the prompt.

### Model calls (B and C)

- **Model**: Ollama, `llama3.2:3b` by default, at temperature 0. Set with `OLLAMA_URL`, `OLLAMA_MODEL` and `OLLAMA_TIMEOUT_MS` (default 120000, since a first call on CPU loads the model).
- **Structured output**: the result schema is converted with `z.toJSONSchema` and sent as Ollama's `format`, so the model is constrained to its shape. The answer is still checked by `checkAnalysis`.
- **One retry**: an answer that isn't JSON, fails the schema or has a quote that isn't in the review is sent back once with the reason, and the model answers again. A second invalid answer fails the analysis.
- **No retry when unavailable**: a refused connection, an HTTP error or a timeout fails at once. Retrying would hold up the one-at-a-time queue (ADR-0004).
- **Prompt (B)**: instructions with the definitions below, then the rating and the review. No examples.
- **Prompt (C)**: B's prompt, with 5 worked examples as earlier user and assistant turns before the review. The examples are written for C (`FEW_SHOT_EXAMPLES` in `src/analysis/prompts.ts`), not taken from the dataset, and each targets a mistake B made on `dev`: mismatch at a middle rating, opinions on aspects the review never names, a twist that is only mentioned, and a shot read as directing. A unit test checks that every example answer passes `checkAnalysis` and that no example text is in the dataset.

## Tools

TypeScript, Zod (result schema and validation), Jest (tests), Ollama (local model, from version B) and our own eval script.

## Shared parts

| Part | Where | Role |
|---|---|---|
| Result schema and quote check | `src/analysis/result.ts` | One Zod schema for all versions. Also rejects a quote that isn't in the review |
| `ReviewAnalyzer` | `src/analysis/ReviewAnalyzer.ts` | The interface each version implements |
| Version registry | `src/analysis/index.ts` | Maps `ANALYZER` to a version |
| Analysis service | `src/services/analysis.service.ts` | Runs the analysis in the background, stores it, builds the movie summary |
| `LlmClient` | added with version B | Hides Ollama so it can be replaced or faked in tests |

## Definitions used by every version and by the labels

- **Plot** includes story, script, dialogue, pacing and ending. **Cinematography** includes camera work, visuals and animation. **Acting** includes naming an actor's performance.
- **Mixed**: the same aspect gets both praise and criticism.
- **Not mentioned**: the aspect is absent, or named without an opinion.
- **Spoiler**: reveals a death, twist, culprit or ending. Saying that a twist exists is not a spoiler.
- **Mismatch**: rating 8-10 with a mostly negative text, or 1-3 with a mostly positive text. Ratings 4-7 never count.

## Tests (no real model, run with `npm test`)

| Layer | Shared parts and version A | Added with B and C |
|---|---|---|
| Unit | result schema, quote check, version A rules, metrics, dataset checks | prompt building, retry logic, `OllamaClient` against a fake HTTP server |
| Integration | background flow: done, failed, edited meanwhile, deleted meanwhile; summary counts; cascades | the same flow with a fake `LlmClient`: unavailable, timeout, bad JSON, invented quote |
| API | review saved when analysis fails; analysis on reviews; summary on movies | switching versions by configuration only |

## Evals (`npm run eval -- --version=A`)

Evals measure quality, so they run separately from `npm test`. From version B on they need Ollama running.

- **Dataset**: `evals/dataset.json`, 40 labeled reviews written for this project: 10 `dev` and 30 `test`.
- Keywords and prompts may be tuned on `dev` only. Reported scores come from `test`, and few-shot examples must not come from the dataset at all.
- **Results**: `evals/results/`, one file per version and split, with every prediction. The report's failure analysis compares these files.

| Metric | Meaning |
|---|---|
| Aspect accuracy | share of correct aspect labels (5 per review) |
| Aspect macro-F1 | F1 averaged over the four labels, so the common `not_mentioned` doesn't hide errors |
| Spoiler / mismatch precision, recall, F1 | how reliable the flags are, and how many real cases they catch |
| Valid responses | share of answers that pass the schema and the quote check |
| Valid quotes | share of schema-valid answers whose quotes all appear in the review |
| Latency | mean and 95th percentile per review |

## Order of work

1. Shared parts, dataset, version A, eval script. **Checkpoint: score A.**
2. `LlmClient`, `OllamaClient`, version B: timeout, validation, one retry. **Checkpoint: score B.**
3. Version C. **Checkpoint: score C.**
4. `npm run analysis:retry`: re-analyze failed, stuck or missing reviews.
5. Report (up to 3 pages): results table, failure analysis, production decision. Done: [ANALYSIS_REPORT.md](ANALYSIS_REPORT.md).
