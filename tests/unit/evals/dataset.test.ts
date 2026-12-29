import { loadDataset } from '../../../evals/dataset';

const all = loadDataset();

describe('eval dataset', () => {
  it('has 10 dev and 30 test reviews, with unique ids and texts', () => {
    expect(all.filter((item) => item.split === 'dev')).toHaveLength(10);
    expect(all.filter((item) => item.split === 'test')).toHaveLength(30);
    expect(new Set(all.map((item) => item.id)).size).toBe(40);
    expect(new Set(all.map((item) => item.text)).size).toBe(40);
  });

  it.each(['dev', 'test'])('%s covers every sentiment, spoilers and mismatches', (split) => {
    const items = all.filter((item) => item.split === split);
    const labels = new Set(items.flatMap((item) => Object.values(item.expected.aspects)));
    expect([...labels].sort()).toEqual(['mixed', 'negative', 'positive']);
    expect(items.some((item) => item.expected.spoiler)).toBe(true);
    expect(items.some((item) => item.expected.mismatch)).toBe(true);
  });

  it('labels a mismatch only at the ratings where the definition allows one', () => {
    for (const { expected, rating } of all) if (expected.mismatch) expect(rating <= 3 || rating >= 8).toBe(true);
  });
});
