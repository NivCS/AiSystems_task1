import type { ReviewAnalyzer } from './ReviewAnalyzer';
import { RulesAnalyzer } from './RulesAnalyzer';

/** Values of the ANALYZER setting. */
export const ANALYZER_NAMES = ['rules'] as const;
export type AnalyzerName = (typeof ANALYZER_NAMES)[number];

const FACTORIES: Record<AnalyzerName, () => ReviewAnalyzer> = {
  rules: () => new RulesAnalyzer(),
};

export const createAnalyzer = (name: AnalyzerName): ReviewAnalyzer => FACTORIES[name]();
