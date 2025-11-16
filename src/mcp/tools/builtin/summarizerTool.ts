import { z } from 'zod';

import type { ToolDefinition } from '../baseTool.js';
import type { LLMProvider } from '../../../clients/openaiClient.js';

const inputSchema = z.object({
  text: z.string().min(1),
  model: z.string().default('gpt-4o-mini'),
});

export const summarizerTool = (llm: LLMProvider): ToolDefinition<typeof inputSchema, { summary: string }> => ({
  name: 'text_summarizer',
  description: 'Summarizes long text into concise bullet points using the configured LLM.',
  inputSchema,
  async execute({ input }) {
    const response = await llm.chat({
      model: input.model,
      messages: [
        { role: 'system', content: 'You are a concise technical summarizer.' },
        { role: 'user', content: `Summarize the following text in 3 bullet points:\n${input.text}` },
      ],
      temperature: 0.2,
      maxTokens: 400,
    });

    return {
      success: true,
      data: { summary: response.content },
      metadata: {
        promptTokens: response.promptTokens,
        completionTokens: response.completionTokens,
      },
    };
  },
});
