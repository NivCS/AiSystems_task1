export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LlmRequest {
  messages: ChatMessage[];
  /** JSON Schema the answer must follow. */
  schema: Record<string, unknown>;
}

/** Hides the model server, so it can be replaced or faked in tests. */
export interface LlmClient {
  /** Resolves with the model's raw answer text. Rejects with `LlmUnavailableError`. */
  complete(request: LlmRequest): Promise<string>;
}

/** No answer: the server is down, refused the call, or timed out. Not retried. */
export class LlmUnavailableError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'LlmUnavailableError';
  }
}
