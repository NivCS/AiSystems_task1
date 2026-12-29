import { computeMetrics, type EvalRow } from '../../../evals/metrics';
import { ASPECTS, OPINIONS, type AnalysisResult } from '../../../src/analysis/result';

type Labels = { acting?: (typeof OPINIONS)[number]; spoiler?: boolean; mismatch?: boolean };
const expected = ({ acting, spoiler = false, mismatch = false }: Labels) => ({
  aspects: acting ? { acting } : {},
  spoiler,
  mismatch,
});
const predicted = ({ acting, spoiler = false, mismatch = false }: Labels) =>
  ({
    aspects: Object.fromEntries(
      ASPECTS.map((a) => [a, { sentiment: (a === 'acting' && acting) || 'not_mentioned', quote: null }]),
    ),
    spoiler: { isSpoiler: spoiler, reason: 'x' },
    mismatch,
  }) as AnalysisResult;
const row = (want: Labels, got: Labels | 'schema' | 'quote' | 'unavailable', latencyMs = 10): EvalRow =>
  typeof got === 'string'
    ? { expected: expected(want), result: null, failure: got, latencyMs }
    : { expected: expected(want), result: predicted(got), latencyMs };

describe('computeMetrics', () => {
  it('scores perfect predictions as 1', () => {
    const labels: Labels = { acting: 'positive', spoiler: true, mismatch: true };
    expect(computeMetrics([row(labels, labels)])).toMatchObject({
      reviews: 1,
      aspectAccuracy: 1,
      aspectMacroF1: 1,
      spoiler: { precision: 1, recall: 1, f1: 1 },
      mismatch: { precision: 1, recall: 1, f1: 1 },
      validResponses: 1,
      validQuotes: 1,
    });
  });

  it('computes accuracy, macro-F1, precision and recall', () => {
    const m = computeMetrics([
      row({ acting: 'positive', spoiler: true }, { acting: 'negative', spoiler: true }),
      row({ acting: 'positive', spoiler: true }, { acting: 'positive' }),
      row({}, { spoiler: true }),
    ]);
    expect(m.aspectAccuracy).toBeCloseTo(14 / 15);
    // positive: P 1, R 1/2, F1 2/3. negative: F1 0. not_mentioned: F1 1. mixed never occurs, so it is left out.
    expect(m.aspectMacroF1).toBeCloseTo((2 / 3 + 0 + 1) / 3);
    expect(m.spoiler).toEqual({ precision: 0.5, recall: 0.5, f1: 0.5 });
  });

  it('counts a failed analysis as wrong aspects and as no flag', () => {
    const m = computeMetrics([
      row({ spoiler: true }, 'schema'),
      row({}, 'quote'),
      row({}, 'unavailable'),
      row({}, {}),
    ]);
    expect(m.aspectAccuracy).toBe(0.25);
    expect(m.spoiler.recall).toBe(0);
    expect(m.validResponses).toBe(0.25);
    expect(m.validQuotes).toBe(0.5);
  });

  it('reports null, not 0, when a score is undefined', () => {
    expect(computeMetrics([row({}, {})]).spoiler).toEqual({ precision: null, recall: null, f1: null });
  });

  it('reports mean and 95th percentile latency', () => {
    const rows = Array.from({ length: 20 }, (_, i) => row({}, {}, i + 1));
    expect(computeMetrics(rows).latencyMs).toEqual({ mean: 10.5, p95: 19 });
  });
});
