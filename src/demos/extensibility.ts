import { resolve } from 'node:path';

import { MCPServer } from '../mcp/server.js';

async function run(): Promise<void> {
  const server = new MCPServer();
  const pluginPath = resolve('dist/examples/plugins/stockQuoteTool.js');
  console.log('Loading plugin module:', pluginPath);
  await server.loadToolModules([pluginPath]);

  const registered = server.listTools();
  console.log('Tools after dynamic load:', registered);
}

run().catch((error) => {
  console.error('Extensibility demo failed:', error);
  process.exitCode = 1;
});
