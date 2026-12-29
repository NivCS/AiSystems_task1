import { ASPECTS, checkAnalysis, InvalidAnalysisError, type AnalysisResult } from '../../../src/analysis/result';

const TEXT = 'The acting is  superb.\nI didn’t like the plot.';
const none = { sentiment: 'not_mentioned', quote: null };
const valid = (aspects: object = {}, extra: object = {}) => ({
  aspects: { ...Object.fromEntries(ASPECTS.map((a) => [a, none])), ...aspects },
  spoiler: { isSpoiler: false, reason: 'No plot event is revealed.' },
  mismatch: false,
  ...extra,
});
const reasonOf = (result: unknown): string => {
  try {
    checkAnalysis(result, TEXT);
  } catch (err) {
    if (err instanceof InvalidAnalysisError) return err.reason;
    throw err;
  }
  return 'accepted';
};

describe('checkAnalysis', () => {
  it('returns a valid result', () => {
    const result = valid({ acting: { sentiment: 'positive', quote: 'The acting is  superb.' } });
    expect(checkAnalysis(result, TEXT)).toEqual(result);
  });

  it.each(['the ACTING is superb', "I didn't like the plot", 'superb. I didn’t'])(
    'ignores case, spacing and quote style: %s',
    (quote) => {
      expect(reasonOf(valid({ acting: { sentiment: 'positive', quote } }))).toBe('accepted');
    },
  );

  it.each([
    ['an invented quote', 'The acting is terrible.'],
    ['an empty quote', '  '],
    ['no quote', null],
  ])('rejects an opinion with %s', (_name, quote) => {
    expect(reasonOf(valid({ acting: { sentiment: 'positive', quote } }))).toBe('quote');
  });

  it('drops a quote given for an aspect that is not mentioned', () => {
    const result: AnalysisResult = checkAnalysis(
      valid({ music: { sentiment: 'not_mentioned', quote: 'anything' } }),
      TEXT,
    );
    expect(result.aspects.music).toEqual(none);
  });

  it.each([
    ['null', null],
    ['an unknown sentiment', valid({ plot: { sentiment: 'good', quote: 'the plot' } })],
    ['a missing aspect', valid({ music: undefined })],
    ['a missing mismatch', valid({}, { mismatch: undefined })],
    ['a non-boolean mismatch', valid({}, { mismatch: 'no' })],
    ['a spoiler without a reason', valid({}, { spoiler: { isSpoiler: true, reason: ' ' } })],
  ])('rejects %s', (_name, result) => {
    expect(reasonOf(result)).toBe('schema');
  });
});
