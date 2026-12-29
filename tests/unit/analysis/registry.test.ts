import { ANALYZER_NAMES, createAnalyzer } from '../../../src/analysis';
import { LlmAnalyzer } from '../../../src/analysis/LlmAnalyzer';
import { OllamaClient } from '../../../src/analysis/llm/OllamaClient';
import { RulesAnalyzer } from '../../../src/analysis/RulesAnalyzer';
import { getLlmEnv } from '../../../src/config/llm';

const OLLAMA_VARS = ['OLLAMA_URL', 'OLLAMA_MODEL', 'OLLAMA_TIMEOUT_MS'];
afterEach(() => OLLAMA_VARS.forEach((name) => delete process.env[name]));

describe('analyzer registry', () => {
  it('offers rules and basic', () => {
    expect(ANALYZER_NAMES).toEqual(['rules', 'basic']);
    expect(createAnalyzer('rules')).toBeInstanceOf(RulesAnalyzer);
    expect(createAnalyzer('basic')).toBeInstanceOf(LlmAnalyzer);
  });
});

describe('getLlmEnv', () => {
  it('has defaults for a local Ollama', () => {
    expect(getLlmEnv()).toEqual({
      OLLAMA_URL: 'http://localhost:11434',
      OLLAMA_MODEL: 'llama3.2:3b',
      OLLAMA_TIMEOUT_MS: 120_000,
    });
  });

  it('reads the variables', () => {
    Object.assign(process.env, { OLLAMA_URL: 'http://gpu-box:11434', OLLAMA_MODEL: 'qwen', OLLAMA_TIMEOUT_MS: '5000' });
    expect(getLlmEnv()).toEqual({ OLLAMA_URL: 'http://gpu-box:11434', OLLAMA_MODEL: 'qwen', OLLAMA_TIMEOUT_MS: 5000 });
  });

  it.each([
    ['OLLAMA_URL', 'not a url'],
    ['OLLAMA_TIMEOUT_MS', '0'],
    ['OLLAMA_TIMEOUT_MS', 'soon'],
  ])('rejects %s=%s', (name, value) => {
    process.env[name] = value;
    expect(() => getLlmEnv()).toThrow(name);
  });

  it('is what the basic analyzer uses', () => {
    expect(OllamaClient.fromEnv()).toEqual(
      new OllamaClient({ baseUrl: 'http://localhost:11434', model: 'llama3.2:3b', timeoutMs: 120_000 }),
    );
  });
});
