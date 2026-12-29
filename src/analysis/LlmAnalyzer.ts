import { z } from 'zod';
import type { LlmClient, LlmRequest } from './llm/LlmClient';
import type { PromptBuilder } from './prompts';
import { analysisResultSchema, checkAnalysis, InvalidAnalysisError, type AnalysisResult } from './result';
import type { ReviewAnalyzer, ReviewInput } from './ReviewAnalyzer';

/** Sent as Ollama's `format`, so the model can only answer in this shape. */
const RESULT_JSON_SCHEMA = z.toJSONSchema(analysisResultSchema) as Record<string, unknown>;

function parse(answer: string, reviewText: string): AnalysisResult {
  let json: unknown;
  try {
    json = JSON.parse(answer);
  } catch {
    throw new InvalidAnalysisError('schema', 'The answer is not JSON');
  }
  return checkAnalysis(json, reviewText);
}

/**
 * Versions B and C: one model call, checked, with one retry for an invalid answer.
 * They differ only in the prompt. An unavailable model is not retried (docs/ANALYSIS_PLAN.md).
 */
export class LlmAnalyzer implements ReviewAnalyzer {
  constructor(
    private readonly client: LlmClient,
    private readonly buildPrompt: PromptBuilder,
  ) {}

  async analyze(review: ReviewInput): Promise<AnalysisResult> {
    const request: LlmRequest = { messages: this.buildPrompt(review), schema: RESULT_JSON_SCHEMA };
    const first = await this.client.complete(request);
    try {
      return parse(first, review.text);
    } catch (err) {
      if (!(err instanceof InvalidAnalysisError)) throw err;
      const retry: LlmRequest = {
        ...request,
        messages: [
          ...request.messages,
          { role: 'assistant', content: first },
          {
            role: 'user',
            content: `Your answer was rejected: ${err.message}. Answer again with JSON only. Copy every quote word for word from the review.`,
          },
        ],
      };
      return parse(await this.client.complete(retry), review.text);
    }
  }
}
