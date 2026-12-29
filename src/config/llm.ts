import { z } from 'zod';

/** Settings for the model-based analyzers (docs/ANALYSIS_PLAN.md). All have defaults for a local Ollama. */
export const llmEnvSchema = z.object({
  OLLAMA_URL: z.url().default('http://localhost:11434'),
  OLLAMA_MODEL: z.string().min(1).default('llama3.2:3b'),
  // A first call on CPU loads the model, which can take a minute.
  OLLAMA_TIMEOUT_MS: z.coerce.number().int().positive().default(120_000),
});

export type LlmEnv = z.infer<typeof llmEnvSchema>;

/**
 * Read on its own, without the database settings, so the eval script can use it.
 * Not cached: it is read once per analyzer.
 */
export function getLlmEnv(): LlmEnv {
  const result = llmEnvSchema.safeParse(process.env);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment: ${problems}`);
  }
  return result.data;
}
