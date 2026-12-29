import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { LlmUnavailableError, type LlmRequest } from '../../../../src/analysis/llm/LlmClient';
import { OllamaClient } from '../../../../src/analysis/llm/OllamaClient';

type Handler = (req: IncomingMessage, body: string, res: ServerResponse) => void;

let server: Server;
let handler: Handler;
let baseUrl: string;

beforeAll(async () => {
  server = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => handler(req, body, res));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

const request: LlmRequest = {
  messages: [
    { role: 'system', content: 'Analyze.' },
    { role: 'user', content: 'Great film.' },
  ],
  schema: { type: 'object' },
};
const client = (timeoutMs = 1000) => new OllamaClient({ baseUrl, model: 'test-model', timeoutMs });
const reply = (res: ServerResponse, status: number, body: unknown) => {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
};

describe('OllamaClient', () => {
  it('posts the chat with the schema as format, at temperature 0, and returns the content', async () => {
    let seen: { method?: string; url?: string; body?: unknown } = {};
    handler = (req, body, res) => {
      seen = { method: req.method, url: req.url, body: JSON.parse(body) };
      reply(res, 200, { message: { role: 'assistant', content: '{"ok":true}' } });
    };
    await expect(client().complete(request)).resolves.toBe('{"ok":true}');
    expect(seen).toEqual({
      method: 'POST',
      url: '/api/chat',
      body: {
        model: 'test-model',
        messages: request.messages,
        format: request.schema,
        stream: false,
        options: { temperature: 0 },
      },
    });
  });

  it('reports an HTTP error as unavailable, with the server message', async () => {
    handler = (_req, _body, res) => reply(res, 404, { error: 'model "test-model" not found' });
    const call = client().complete(request);
    await expect(call).rejects.toBeInstanceOf(LlmUnavailableError);
    await expect(call).rejects.toThrow('not found');
  });

  it('reports an answer without content as unavailable', async () => {
    handler = (_req, _body, res) => reply(res, 200, { done: true });
    await expect(client().complete(request)).rejects.toBeInstanceOf(LlmUnavailableError);
  });

  it('reports a slow answer as a timeout', async () => {
    handler = (_req, _body, res) => setTimeout(() => reply(res, 200, { message: { content: '{}' } }), 500);
    const call = client(50).complete(request);
    await expect(call).rejects.toBeInstanceOf(LlmUnavailableError);
    await expect(call).rejects.toThrow('timed out');
  });

  it('reports a refused connection as unavailable', async () => {
    const closed = new OllamaClient({ baseUrl: 'http://127.0.0.1:1', model: 'test-model', timeoutMs: 1000 });
    await expect(closed.complete(request)).rejects.toBeInstanceOf(LlmUnavailableError);
  });
});
