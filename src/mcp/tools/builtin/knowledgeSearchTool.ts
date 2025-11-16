import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { z } from 'zod';

import type { ToolDefinition } from '../baseTool.js';
import { logger } from '../../../logger.js';

const inputSchema = z.object({
  query: z.string().min(1),
});

export type KnowledgeSearchInput = z.infer<typeof inputSchema>;

type KnowledgeSearchResult = {
  snippet: string;
  source: string;
};

export const knowledgeSearchTool: ToolDefinition<typeof inputSchema, KnowledgeSearchResult> = {
  name: 'knowledge_search',
  description: 'Searches curated knowledge base snippets stored as markdown files.',
  inputSchema,
  async execute({ input }) {
    const docsDir = join(process.cwd(), 'docs');
    const files = ['architecture.md'];

    for (const fileName of files) {
      const fullPath = join(docsDir, fileName);
      const content = await readFile(fullPath, 'utf-8');
      const idx = content.toLowerCase().indexOf(input.query.toLowerCase());

      if (idx >= 0) {
        const start = Math.max(0, idx - 80);
        const end = Math.min(content.length, idx + 160);
        const snippet = content.slice(start, end);
        return { success: true, data: { snippet, source: fileName } };
      }
    }

    logger.warn({ query: input.query }, 'Knowledge search returned no results');
    return { success: false, data: { snippet: '', source: '' } };
  },
};
