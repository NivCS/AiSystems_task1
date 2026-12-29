import { basicPrompt, FEW_SHOT_EXAMPLES, improvedPrompt } from '../../../src/analysis/prompts';
import { checkAnalysis } from '../../../src/analysis/result';
import { loadDataset } from '../../../evals/dataset';

const review = { text: 'The acting is superb, but the ending drags.', rating: 9 };
const normalize = (text: string) => text.toLowerCase().replace(/\s+/g, ' ').trim();

describe('improvedPrompt', () => {
  it("is basic's prompt with the examples as earlier turns", () => {
    const basic = basicPrompt(review);
    const improved = improvedPrompt(review);
    expect(improved[0]).toEqual(basic[0]);
    expect(improved.at(-1)).toEqual(basic.at(-1));

    const examples = improved.slice(1, -1);
    expect(examples).toHaveLength(FEW_SHOT_EXAMPLES.length * 2);
    FEW_SHOT_EXAMPLES.forEach((example, i) => {
      expect(examples[2 * i]).toEqual(basicPrompt(example.review)[1]);
      expect(examples[2 * i + 1]).toEqual({ role: 'assistant', content: JSON.stringify(example.answer) });
    });
  });
});

describe('FEW_SHOT_EXAMPLES', () => {
  it('have answers that pass the same check as the model', () => {
    for (const { review: input, answer } of FEW_SHOT_EXAMPLES) {
      expect(checkAnalysis(structuredClone(answer), input.text)).toEqual(answer);
    }
  });

  it('show both values of each flag, and a review with no aspect mentioned', () => {
    const answers = FEW_SHOT_EXAMPLES.map((e) => e.answer);
    expect(new Set(answers.map((a) => a.spoiler.isSpoiler))).toEqual(new Set([true, false]));
    expect(new Set(answers.map((a) => a.mismatch))).toEqual(new Set([true, false]));
    expect(answers.some((a) => Object.values(a.aspects).every((x) => x.sentiment === 'not_mentioned'))).toBe(true);
  });

  it('follow the mismatch rule: never for ratings 4 to 7', () => {
    for (const { review: input, answer } of FEW_SHOT_EXAMPLES) {
      if (input.rating >= 4 && input.rating <= 7) expect(answer.mismatch).toBe(false);
    }
  });

  it('do not come from the eval dataset', () => {
    const dataset = loadDataset().map((item) => normalize(item.text));
    for (const { review: input } of FEW_SHOT_EXAMPLES) {
      const text = normalize(input.text);
      expect(dataset.some((item) => item.includes(text) || text.includes(item))).toBe(false);
    }
  });
});
