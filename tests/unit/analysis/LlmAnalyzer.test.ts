import { LlmAnalyzer } from '../../../src/analysis/LlmAnalyzer';
import { LlmUnavailableError, type LlmClient, type LlmRequest } from '../../../src/analysis/llm/LlmClient';
import { basicPrompt } from '../../../src/analysis/prompts';
import { ASPECTS, InvalidAnalysisError } from '../../../src/analysis/result';

const review = { text: 'The acting is superb, but the ending drags.', rating: 9 };

const answer = (actingQuote = 'The acting is superb') =>
  JSON.stringify({
    aspects: {
      ...Object.fromEntries(ASPECTS.map((a) => [a, { sentiment: 'not_mentioned', quote: null }])),
      acting: { sentiment: 'positive', quote: actingQuote },
    },
    spoiler: { isSpoiler: false, reason: 'Nothing about the plot is revealed.' },
    mismatch: false,
  });

/** A client that gives the answers in order and records each request. */
function fakeClient(...answers: (string | Error)[]) {
  const requests: LlmRequest[] = [];
  const client: LlmClient = {
    complete: async (req) => {
      requests.push(structuredClone(req));
      const next = answers.shift();
      if (next === undefined) throw new Error('no more answers');
      if (next instanceof Error) throw next;
      return next;
    },
  };
  return { client, requests };
}

describe('basicPrompt', () => {
  it('gives instructions, then the rating and the review', () => {
    const [system, user, ...rest] = basicPrompt(review);
    expect(rest).toEqual([]);
    expect(system.role).toBe('system');
    for (const term of [...ASPECTS, 'not_mentioned', 'mixed', 'spoiler', 'mismatch']) expect(system.content).toContain(term);
    expect(user).toEqual({ role: 'user', content: expect.stringContaining(review.text) });
    expect(user.content).toContain('9/10');
  });
});

describe('LlmAnalyzer', () => {
  it('sends the prompt with the result schema and returns the checked answer', async () => {
    const { client, requests } = fakeClient(answer());
    const result = await new LlmAnalyzer(client, basicPrompt).analyze(review);
    expect(result).toMatchObject({ aspects: { acting: { sentiment: 'positive' } }, mismatch: false });
    expect(requests).toHaveLength(1);
    expect(requests[0].messages).toEqual(basicPrompt(review));
    expect(requests[0].schema).toMatchObject({ type: 'object', required: expect.arrayContaining(['aspects']) });
  });

  it.each([
    ['is not JSON', 'Sure! Here is the analysis.'],
    ['has the wrong shape', '{"aspects": {}}'],
    ['invents a quote', answer('Not in the review')],
  ])('asks once more, with the reason, when the answer %s', async (_name, bad) => {
    const { client, requests } = fakeClient(bad, answer());
    await expect(new LlmAnalyzer(client, basicPrompt).analyze(review)).resolves.toBeDefined();
    expect(requests).toHaveLength(2);
    const retry = requests[1].messages;
    expect(retry.slice(0, 2)).toEqual(basicPrompt(review));
    expect(retry[2]).toEqual({ role: 'assistant', content: bad });
    expect(retry[3]).toEqual({ role: 'user', content: expect.stringContaining('rejected') });
  });

  it('fails after a second invalid answer', async () => {
    const { client, requests } = fakeClient('not json', answer('Invented'));
    const call = new LlmAnalyzer(client, basicPrompt).analyze(review);
    await expect(call).rejects.toBeInstanceOf(InvalidAnalysisError);
    await expect(call).rejects.toMatchObject({ reason: 'quote' });
    expect(requests).toHaveLength(2);
  });

  it('does not retry when the model is unavailable', async () => {
    const { client, requests } = fakeClient(new LlmUnavailableError('timed out'), answer());
    await expect(new LlmAnalyzer(client, basicPrompt).analyze(review)).rejects.toBeInstanceOf(LlmUnavailableError);
    expect(requests).toHaveLength(1);
  });
});
