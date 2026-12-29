import { createLlmClient } from './llm';
import { LlmAnalyzer } from './LlmAnalyzer';
import { basicPrompt } from './prompts';
import type { ReviewAnalyzer } from './ReviewAnalyzer';
import { RulesAnalyzer } from './RulesAnalyzer';

/** Values of the ANALYZER setting. */
export const ANALYZER_NAMES = ['rules', 'basic'] as const;
export type AnalyzerName = (typeof ANALYZER_NAMES)[number];

const FACTORIES: Record<AnalyzerName, () => ReviewAnalyzer> = {
  rules: () => new RulesAnalyzer(),
  basic: () => new LlmAnalyzer(createLlmClient(), basicPrompt),
};

export const createAnalyzer = (name: AnalyzerName): ReviewAnalyzer => FACTORIES[name]();
