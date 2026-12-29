import { z } from 'zod';

export const ASPECTS = ['acting', 'plot', 'directing', 'cinematography', 'music'] as const;
export type Aspect = (typeof ASPECTS)[number];

/** The sentiments that express an opinion, and so need a quote. */
export const OPINIONS = ['positive', 'negative', 'mixed'] as const;
export const SENTIMENTS = [...OPINIONS, 'not_mentioned'] as const;
export type Sentiment = (typeof SENTIMENTS)[number];

const aspectSchema = z.object({ sentiment: z.enum(SENTIMENTS), quote: z.string().nullable() });

/** What every analyzer version must return. */
export const analysisResultSchema = z.object({
  aspects: z.object({
    acting: aspectSchema,
    plot: aspectSchema,
    directing: aspectSchema,
    cinematography: aspectSchema,
    music: aspectSchema,
  }),
  spoiler: z.object({ isSpoiler: z.boolean(), reason: z.string().trim().min(1) }),
  mismatch: z.boolean(),
});
export type AnalysisResult = z.output<typeof analysisResultSchema>;

export class InvalidAnalysisError extends Error {
  constructor(
    /** `schema`: wrong shape. `quote`: right shape, but a quote isn't in the review. */
    public readonly reason: 'schema' | 'quote',
    message: string,
  ) {
    super(message);
    this.name = 'InvalidAnalysisError';
  }
}

const normalize = (text: string): string =>
  text.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim().toLowerCase();

/** Validates an analyzer's answer, including that every quote really appears in the review. */
export function checkAnalysis(answer: unknown, reviewText: string): AnalysisResult {
  const parsed = analysisResultSchema.safeParse(answer);
  if (!parsed.success) throw new InvalidAnalysisError('schema', z.prettifyError(parsed.error));

  const result = parsed.data;
  const text = normalize(reviewText);
  for (const aspect of ASPECTS) {
    const { sentiment, quote } = result.aspects[aspect];
    if (sentiment === 'not_mentioned') {
      result.aspects[aspect].quote = null;
      continue;
    }
    const normalized = normalize(quote ?? '');
    if (!normalized || !text.includes(normalized)) {
      throw new InvalidAnalysisError('quote', `The ${aspect} quote is missing or not in the review`);
    }
  }
  return result;
}
