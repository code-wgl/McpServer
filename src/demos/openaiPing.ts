import { OpenAIClient } from '../clients/openaiClient.js';
import type { ChatCompletionResult } from '../clients/openaiClient.js';
import { logger } from '../logger.js';

async function run(): Promise<void> {
  const client = new OpenAIClient();
  const result: ChatCompletionResult = await client.chat({
    model: 'gpt-4o-mini',
    messages: [
      { role: 'system', content: 'You are a helpful assistant.' },
      { role: 'user', content: 'Reply with a fun fact about the MCP protocol.' },
    ],
    temperature: 0.5,
    maxTokens: 200,
  });

  logger.info({ tokens: result.totalTokens } as Record<string, unknown>, 'Received response from OpenAI');
  console.log('OpenAI reply:', result.content);
}

run().catch((error) => {
  logger.error({ err: error } as Record<string, unknown>, 'OpenAI ping failed');
  process.exitCode = 1;
});
