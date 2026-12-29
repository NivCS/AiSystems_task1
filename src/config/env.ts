import { z } from 'zod';
import { ANALYZER_NAMES } from '../analysis';
import { llmEnvSchema } from './llm';

const envSchema = z.object({
  MONGODB_URI: z.string().min(1),
  MONGODB_DB_NAME: z.string().min(1),
  JWT_SECRET: z.string().min(1),
  // A unit is required: jsonwebtoken reads a bare "3600" as milliseconds.
  JWT_EXPIRES_IN: z.string().regex(/^\d+[smhd]$/, 'must look like 30m, 1h or 7d').default('1h'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  /** Which review analysis version runs (docs/ANALYSIS_PLAN.md). */
  ANALYZER: z.enum(ANALYZER_NAMES).default('rules'),
  // Checked at startup too, so a bad value stops the server instead of failing every analysis.
  ...llmEnvSchema.shape,
});

export type Env = z.infer<typeof envSchema>;

let cached: Env | undefined;

/** Validated environment. Throws naming every missing or invalid variable. */
export function getEnv(): Env {
  if (!cached) {
    const result = envSchema.safeParse(process.env);
    if (!result.success) {
      const problems = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
      throw new Error(`Invalid environment: ${problems}`);
    }
    cached = result.data;
  }
  return cached;
}
