import { ASPECTS, checkAnalysis, type Aspect } from '../../../src/analysis/result';
import { RulesAnalyzer } from '../../../src/analysis/RulesAnalyzer';

const analyzer = new RulesAnalyzer();
/** Every output must also pass the check that all versions share. */
const analyze = async (text: string, rating = 5) => checkAnalysis(await analyzer.analyze({ text, rating }), text);
const sentiments = async (text: string) => {
  const { aspects } = await analyze(text);
  return Object.fromEntries(
    ASPECTS.filter((a) => aspects[a].sentiment !== 'not_mentioned').map((a) => [a, aspects[a].sentiment]),
  );
};

describe('RulesAnalyzer aspects', () => {
  const cases: [string, Partial<Record<Aspect, string>>][] = [
    ['The acting was superb.', { acting: 'positive' }],
    ['The story is boring and predictable.', { plot: 'negative' }],
    ['Great acting but a terrible plot.', { acting: 'positive', plot: 'negative' }],
    ['The music was beautiful, the directing was awful.', { music: 'positive', directing: 'negative' }],
    ['The plot, the acting and the music were awful.', { plot: 'negative', acting: 'negative', music: 'negative' }],
    ['The acting was not good.', { acting: 'negative' }],
    ["The soundtrack isn't bad.", { music: 'positive' }],
    ['The plot starts great. Later the plot gets boring.', { plot: 'mixed' }],
    ['The cinematography is gorgeous and ugly at once.', { cinematography: 'mixed' }],
    ['I watched it on Tuesday.', {}],
    ['The plot takes place in Rome.', {}],
    ['A practical guide to factories.', {}],
    ['...', {}],
  ];
  it.each(cases)('%s', async (text, expected) => {
    expect(await sentiments(text)).toEqual(expected);
  });

  it('quotes only the clause about the aspect', async () => {
    const { aspects } = await analyze('I saw it twice. Great acting but a terrible plot.');
    expect(aspects.acting.quote).toBe('Great acting');
    expect(aspects.plot.quote).toBe('a terrible plot');
  });

  it('quotes both sides of a mixed opinion', async () => {
    const { aspects } = await analyze('The plot starts great. Later the plot gets boring.');
    expect(aspects.plot.quote).toBe('The plot starts great. Later the plot gets boring');
  });
});

describe('RulesAnalyzer spoilers', () => {
  it.each([
    'I cried when the hero dies at the end.',
    'It turns out that the butler did it.',
    'Spoiler: they never leave the island.',
    'He was dead all along.',
  ])('flags: %s', async (text) => {
    const { spoiler } = await analyze(text);
    expect(spoiler.isSpoiler).toBe(true);
    expect(spoiler.reason).toMatch(/^The review says ".+", which usually reveals a plot detail\.$/);
  });

  it.each(['No spoilers here, just go and see it.', 'A spoiler-free opinion: wonderful.', 'There is a clever twist.'])(
    'does not flag: %s',
    async (text) => {
      expect((await analyze(text)).spoiler.isSpoiler).toBe(false);
    },
  );
});

describe('RulesAnalyzer mismatch', () => {
  const praise = 'Wonderful film. I loved it.';
  const complaints = 'Boring, predictable and a waste of time.';
  it.each([
    [10, complaints, true],
    [8, complaints, true],
    [7, complaints, false],
    [1, complaints, false],
    [1, praise, true],
    [3, praise, true],
    [4, praise, false],
    [10, praise, false],
    [10, 'I watched it on Tuesday.', false],
    [10, 'Good start, bad finish.', false],
  ])('rating %i with "%s": %s', async (rating, text, expected) => {
    expect((await analyze(text, rating)).mismatch).toBe(expected);
  });
});
