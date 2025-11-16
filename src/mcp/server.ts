import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';

import { OpenAIClient } from '../clients/openaiClient.js';
import { env } from '../config/env.js';
import { logger } from '../logger.js';

import { ToolRegistry } from './registry.js';
import type { AnyToolDefinition, ToolResult } from './tools/baseTool.js';
import { knowledgeSearchTool } from './tools/builtin/knowledgeSearchTool.js';
import { summarizerTool } from './tools/builtin/summarizerTool.js';

export interface MCPServerOptions {
  transport?: Transport;
  registry?: ToolRegistry;
  tools?: AnyToolDefinition[];
}

export class MCPServer {
  private readonly transport: Transport;
  private readonly server: McpServer;
  private readonly openAIClient?: OpenAIClient;
  private readonly registry: ToolRegistry;
  private readonly registeredToolNames = new Set<string>();

  constructor(options: MCPServerOptions = {}) {
    this.transport = options.transport ?? new StdioServerTransport();
    this.registry = options.registry ?? new ToolRegistry();
    this.openAIClient = env.OPENAI_API_KEY ? new OpenAIClient() : undefined;
    this.server = new McpServer(
      { name: env.MCP_SERVER_NAME, version: '1.0.0' },
      {
        capabilities: {
          tools: {},
        },
      },
    );

    this.registerBuiltinTools();
    options.tools?.forEach((tool) => this.addTool(tool));
  }

  private registerBuiltinTools(): void {
    this.addTool(knowledgeSearchTool);
    if (this.openAIClient) {
      this.addTool(summarizerTool(this.openAIClient));
    } else {
      logger.warn('OPENAI_API_KEY not set; skipping registration of summarizer tool.');
    }
  }

  private addTool(tool: AnyToolDefinition): void {
    this.registry.register(tool);
    this.registerToolWithServer(tool);
  }

  private registerToolWithServer(tool: AnyToolDefinition): void {
    if (this.registeredToolNames.has(tool.name)) {
      return;
    }

    this.server.registerTool(
      tool.name,
      {
        description: tool.description,
        inputSchema: tool.inputSchema,
      },
      async (args: unknown) => this.handleToolInvocation(tool, args),
    );

    this.registeredToolNames.add(tool.name);
  }

  private async handleToolInvocation(tool: AnyToolDefinition, rawArgs: unknown): Promise<CallToolResult> {
    const input: unknown = tool.inputSchema.parse(rawArgs ?? {});
    const result = await tool.execute({ input });
    return this.adaptToolResult(result);
  }

  private adaptToolResult(result: ToolResult): CallToolResult {
    if (!result.success) {
      return {
        content: [
          {
            type: 'text',
            text: result.data ? JSON.stringify(result.data) : 'Tool execution failed',
          },
        ],
        isError: true,
        ...(result.metadata ? { _meta: result.metadata } : {}),
      };
    }

    const response: CallToolResult = {
      content: typeof result.data === 'string' ? [{ type: 'text', text: result.data }] : [],
      ...(result.metadata ? { _meta: result.metadata } : {}),
    };

    if (typeof result.data !== 'string') {
      response.structuredContent = result.data as Record<string, unknown>;
    }

    return response;
  }

  async start(): Promise<void> {
    logger.info('Starting MCP server...');
    await this.server.connect(this.transport);
    logger.info('MCP server is ready.');
  }

  async stop(): Promise<void> {
    await this.server.close();
    await this.transport.close();
  }

  registerTool(tool: AnyToolDefinition): void {
    this.addTool(tool);
  }

  async loadToolModules(paths: string[]): Promise<void> {
    const newlyLoaded = await this.registry.loadFromModules(paths);
    newlyLoaded.forEach((tool) => this.registerToolWithServer(tool));
  }

  listTools(): string[] {
    return this.registry.list().map((tool) => tool.name);
  }
}
