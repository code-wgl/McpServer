import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const DEFAULT_COMMAND = 'node';
const DEFAULT_ARGS = ['dist/index.js'];

function parseArgs(value?: string): string[] {
  if (!value) {
    return DEFAULT_ARGS;
  }
  return value
    .split(' ')
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0);
}

async function run(): Promise<void> {
  const command = process.env.MCP_DEMO_SERVER_COMMAND ?? DEFAULT_COMMAND;
  const args = parseArgs(process.env.MCP_DEMO_SERVER_ARGS);

  const envVars: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (typeof value === 'string') {
      envVars[key] = value;
    }
  }

  const transport = new StdioClientTransport({
    command,
    args,
    env: envVars,
  });

  const client = new Client({ name: 'demo-client', version: '1.0.0' });

  await client.connect(transport);

  const tools = await client.listTools({});
  console.log('Tools exposed by server:', tools.tools.map((tool) => tool.name));

  const result = await client.callTool({
    name: 'knowledge_search',
    arguments: {
      query: 'architecture',
    },
  });

  console.log('Knowledge search result:', JSON.stringify(result, null, 2));

  await client.close();
}

run().catch((error) => {
  console.error('Failed to invoke tool:', error);
  process.exitCode = 1;
});
