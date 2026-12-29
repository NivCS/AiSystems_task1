import type { LlmClient } from './LlmClient';
import { OllamaClient } from './OllamaClient';

/** The model server the LLM versions use. Its own module, so tests can replace it. */
export const createLlmClient = (): LlmClient => OllamaClient.fromEnv();
