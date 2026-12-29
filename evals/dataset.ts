import { z } from 'zod';
import { ASPECTS, OPINIONS } from '../src/analysis/result';
import raw from './dataset.json';

const itemSchema = z.strictObject({
  id: z.string().min(1),
  /** `dev` may be used for tuning; reported scores come from `test`. */
  split: z.enum(['dev', 'test']),
  text: z.string().trim().min(1).max(2000),
  rating: z.number().int().min(1).max(10),
  expected: z.strictObject({
    /** Aspects left out are `not_mentioned`. */
    aspects: z.partialRecord(z.enum(ASPECTS), z.enum(OPINIONS)),
    spoiler: z.boolean(),
    mismatch: z.boolean(),
  }),
  /** What makes the review hard, for the failure analysis. */
  note: z.string().optional(),
});
export type EvalItem = z.output<typeof itemSchema>;

export const loadDataset = (): EvalItem[] => z.array(itemSchema).parse(raw);
