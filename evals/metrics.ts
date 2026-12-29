import { ASPECTS, SENTIMENTS, type AnalysisResult } from '../src/analysis/result';
import type { EvalItem } from './dataset';

export interface EvalRow {
  expected: EvalItem['expected'];
  /** null when the analysis failed. */
  result: AnalysisResult | null;
  /** Why it failed: a wrong shape, an invented quote, or no answer at all. */
  failure?: 'schema' | 'quote' | 'unavailable';
  latencyMs: number;
}

const ratio = (part: number, whole: number): number | null => (whole === 0 ? null : part / whole);

/** Scores are null when there is nothing to measure. */
function classScores(pairs: { expected: boolean; predicted: boolean }[]) {
  const count = (expected: boolean, predicted: boolean) =>
    pairs.filter((p) => p.expected === expected && p.predicted === predicted).length;
  const [tp, fp, fn] = [count(true, true), count(false, true), count(true, false)];
  return { precision: ratio(tp, tp + fp), recall: ratio(tp, tp + fn), f1: ratio(2 * tp, 2 * tp + fp + fn) };
}

/** A failed analysis counts as wrong on every aspect and as raising no flag, which is what users would see. */
export function computeMetrics(rows: EvalRow[]) {
  const aspects = rows.flatMap(({ expected, result }) =>
    ASPECTS.map((aspect) => ({
      expected: expected.aspects[aspect] ?? 'not_mentioned',
      predicted: result?.aspects[aspect].sentiment,
    })),
  );
  const f1s = SENTIMENTS.map(
    (s) => classScores(aspects.map((a) => ({ expected: a.expected === s, predicted: a.predicted === s }))).f1,
  ).filter((f1) => f1 !== null);

  const valid = rows.filter((row) => row.result).length;
  const badQuotes = rows.filter((row) => row.failure === 'quote').length;
  const latencies = rows.map((row) => row.latencyMs).sort((a, b) => a - b);

  return {
    reviews: rows.length,
    aspectAccuracy: ratio(aspects.filter((a) => a.expected === a.predicted).length, aspects.length),
    aspectMacroF1: ratio(f1s.reduce((sum, f1) => sum + f1, 0), f1s.length),
    spoiler: classScores(
      rows.map(({ expected, result }) => ({
        expected: expected.spoiler,
        predicted: result?.spoiler.isSpoiler ?? false,
      })),
    ),
    mismatch: classScores(
      rows.map(({ expected, result }) => ({ expected: expected.mismatch, predicted: result?.mismatch ?? false })),
    ),
    validResponses: ratio(valid, rows.length),
    validQuotes: ratio(valid, valid + badQuotes),
    latencyMs: {
      mean: ratio(latencies.reduce((sum, ms) => sum + ms, 0), latencies.length),
      p95: latencies[Math.ceil(latencies.length * 0.95) - 1] ?? null,
    },
  };
}
export type Metrics = ReturnType<typeof computeMetrics>;
