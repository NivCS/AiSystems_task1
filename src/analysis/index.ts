import { createLlmClient } from './llm';
import type { LlmClient } from './llm/LlmClient';
import { LlmAnalyzer } from './LlmAnalyzer';
import { basicPrompt, improvedPrompt } from './prompts';
import type { ReviewAnalyzer } from './ReviewAnalyzer';
import { RulesAnalyzer } from './RulesAnalyzer';

/** Values of the ANALYZER setting. */
export const ANALYZER_NAMES = ['rules', 'basic', 'improved'] as const;
export type AnalyzerName = (typeof ANALYZER_NAMES)[number];

type Factory = (llmClient: () => LlmClient) => ReviewAnalyzer;

const FACTORIES: Record<AnalyzerName, Factory> = {
  rules: () => new RulesAnalyzer(),
  basic: (llmClient) => new LlmAnalyzer(llmClient(), basicPrompt),
  improved: (llmClient) => new LlmAnalyzer(llmClient(), improvedPrompt),
};

/** `llmClient` lets the eval wrap the model server, for example to count calls. */
export const createAnalyzer = (name: AnalyzerName, llmClient: () => LlmClient = createLlmClient): ReviewAnalyzer =>
  FACTORIES[name](llmClient);
