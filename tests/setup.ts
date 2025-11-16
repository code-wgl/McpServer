import { vi } from 'vitest';

process.env.NODE_ENV ??= 'test';
process.env.OPENAI_API_KEY ??= 'test-openai-key';
process.env.MCP_SERVER_NAME ??= 'test-mcp-server';
process.env.LOG_LEVEL ??= 'error';

vi.mock('../src/logger.js', () => ({
  logger: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));
