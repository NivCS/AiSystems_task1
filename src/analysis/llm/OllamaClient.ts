import { getLlmEnv } from '../../config/llm';
import { LlmUnavailableError, type LlmClient, type LlmRequest } from './LlmClient';

export interface OllamaOptions {
  baseUrl: string;
  model: string;
  timeoutMs: number;
}

/** Calls Ollama's chat endpoint (https://github.com/ollama/ollama/blob/main/docs/api.md). */
export class OllamaClient implements LlmClient {
  constructor(private readonly options: OllamaOptions) {}

  static fromEnv(): OllamaClient {
    const { OLLAMA_URL, OLLAMA_MODEL, OLLAMA_TIMEOUT_MS } = getLlmEnv();
    return new OllamaClient({ baseUrl: OLLAMA_URL, model: OLLAMA_MODEL, timeoutMs: OLLAMA_TIMEOUT_MS });
  }

  async complete({ messages, schema }: LlmRequest): Promise<string> {
    const { baseUrl, model, timeoutMs } = this.options;
    const url = new URL('/api/chat', baseUrl);
    let response: Response;
    let body: unknown;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // Temperature 0: the same review gets the same answer, so versions compare fairly.
        body: JSON.stringify({ model, messages, format: schema, stream: false, options: { temperature: 0 } }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      body = await response.json().catch(() => null);
    } catch (err) {
      // A DOMException, which isn't always `instanceof Error` (Jest runs code in another realm).
      if ((err as { name?: unknown } | null)?.name === 'TimeoutError') {
        throw new LlmUnavailableError(`Ollama timed out after ${timeoutMs} ms`, { cause: err });
      }
      const reason = err instanceof Error && err.cause instanceof Error ? err.cause.message : String(err);
      throw new LlmUnavailableError(`Ollama at ${baseUrl} is unreachable: ${reason}`, { cause: err });
    }

    if (!response.ok) {
      const detail = (body as { error?: unknown } | null)?.error;
      throw new LlmUnavailableError(`Ollama answered HTTP ${response.status}${detail ? `: ${String(detail)}` : ''}`);
    }
    const content = (body as { message?: { content?: unknown } } | null)?.message?.content;
    if (typeof content !== 'string') throw new LlmUnavailableError('Ollama answered without a message');
    return content;
  }
}
