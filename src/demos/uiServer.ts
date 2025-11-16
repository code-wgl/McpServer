import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { resolve, dirname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

import { OpenAIClient } from '../clients/openaiClient.js';
import { env } from '../config/env.js';
import { logger } from '../logger.js';
import { knowledgeSearchTool } from '../mcp/tools/builtin/knowledgeSearchTool.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const publicDir = resolve(__dirname, '../../public');

type JsonRecord = Record<string, unknown>;

const MAX_BODY_BYTES = 1 * 1024 * 1024; // 1 MB

let cachedIndexHtml: string | undefined;
let cachedOpenAIClient: OpenAIClient | undefined;

const ensureOpenAIClient = (): OpenAIClient => {
  if (!env.OPENAI_API_KEY) {
    throw new Error('OPENAI_API_KEY is not configured. Set it in your environment or .env file.');
  }

  if (!cachedOpenAIClient) {
    cachedOpenAIClient = new OpenAIClient();
  }

  return cachedOpenAIClient;
};

const readJsonBody = async (req: IncomingMessage): Promise<JsonRecord> => {
  const chunks: Buffer[] = [];
  let total = 0;

  for await (const chunk of req as AsyncIterable<Buffer | string>) {
    const buffer: Buffer = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
    total += buffer.length;
    if (total > MAX_BODY_BYTES) {
      throw new Error('Request body too large');
    }
    chunks.push(buffer);
  }

  const payload = Buffer.concat(chunks).toString('utf-8');
  if (!payload) {
    return {};
  }

  return JSON.parse(payload) as JsonRecord;
};

const sendJson = (res: ServerResponse, status: number, payload: JsonRecord): void => {
  const body = JSON.stringify(payload, null, 2);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body, 'utf-8'),
  });
  res.end(body);
};

const serveFile = async (res: ServerResponse, filePath: string): Promise<void> => {
  try {
    await stat(filePath);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    const stream = createReadStream(filePath, { encoding: 'utf-8' });
    stream.on('error', (error) => {
      const message = error instanceof Error ? error.message : String(error);
      logger.error({ err: message }, 'Failed to stream static asset');
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      }
      res.end('Internal Server Error');
    });
    stream.pipe(res);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    logger.error({ err: message }, 'Failed to serve static asset');
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
  }
};

const handleOpenAI = async (res: ServerResponse, body: JsonRecord): Promise<void> => {
  const { prompt, model } = body;

  if (typeof prompt !== 'string' || prompt.trim().length === 0) {
    sendJson(res, 400, { error: 'prompt must be a non-empty string' });
    return;
  }

  try {
    const client = ensureOpenAIClient();
    const result = await client.chat({
      model: typeof model === 'string' && model.trim().length > 0 ? model : 'gpt-4o-mini',
      messages: [
        { role: 'system', content: 'You are a helpful assistant embedded inside a developer demo UI.' },
        { role: 'user', content: prompt },
      ],
      temperature: 0.6,
      maxTokens: 512,
    });

    sendJson(res, 200, {
      content: result.content,
      tokens: {
        prompt: result.promptTokens,
        completion: result.completionTokens,
        total: result.totalTokens,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unexpected error invoking OpenAI';
    logger.error({ err: message }, 'OpenAI UI demo failed');
    sendJson(res, 500, { error: message });
  }
};

const handleKnowledgeSearch = async (res: ServerResponse, body: JsonRecord): Promise<void> => {
  const parsed = knowledgeSearchTool.inputSchema.safeParse(body);
  if (!parsed.success) {
    sendJson(res, 400, { error: parsed.error.flatten() as JsonRecord });
    return;
  }

  try {
    const result = await knowledgeSearchTool.execute({ input: parsed.data });
    if (!result.success) {
      sendJson(res, 404, { error: 'No knowledge snippet matched the query.' });
      return;
    }

    sendJson(res, 200, {
      snippet: result.data.snippet,
      source: result.data.source,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Tool execution failed';
    logger.error({ err: message }, 'Knowledge search UI demo failed');
    sendJson(res, 500, { error: message });
  }
};

const resolvePublicPath = (urlPath: string): string => {
  const safePath = normalize(urlPath).replace(/^\.\/+/, '');
  return join(publicDir, safePath);
};

const handleRequest = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
  if (!req.url) {
    sendJson(res, 400, { error: 'Malformed request' });
    return;
  }

  const { method } = req;
  const url = new URL(req.url, `http://${req.headers.host ?? 'localhost'}`);
  const path = url.pathname;

  if (method === 'GET') {
    if (path === '/' || path === '/ui-demo.html') {
      if (!cachedIndexHtml) {
        cachedIndexHtml = await readFile(resolvePublicPath('ui-demo.html'), 'utf-8');
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(cachedIndexHtml);
      return;
    }

    if (path.startsWith('/public/')) {
      await serveFile(res, resolvePublicPath(path.replace('/public/', '')));
      return;
    }

    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }

  if (method === 'POST') {
    try {
      const body = await readJsonBody(req);
      if (path === '/api/openai') {
        await handleOpenAI(res, body);
        return;
      }

      if (path === '/api/tools/knowledge_search') {
        await handleKnowledgeSearch(res, body);
        return;
      }

      sendJson(res, 404, { error: 'Unknown API route' });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Invalid request payload';
      sendJson(res, 400, { error: message });
    }
    return;
  }

  res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Method Not Allowed');
};

const server = createServer((req, res) => {
  void handleRequest(req, res);
});

const port = Number(process.env.UI_DEMO_PORT ?? 4399);

server.listen(port, () => {
  logger.info(`UI demo server listening on http://localhost:${port}`);
  if (!env.OPENAI_API_KEY) {
    logger.warn('OPENAI_API_KEY not set. OpenAI demo requests will fail until it is configured.');
  }
});

const shutdown = () => {
  server.close(() => {
    logger.info('UI demo server stopped');
    process.exit(0);
  });
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
