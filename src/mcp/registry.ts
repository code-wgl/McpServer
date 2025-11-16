import { pathToFileURL } from 'node:url';

import { logger } from '../logger.js';

import type { AnyToolDefinition } from './tools/baseTool.js';

export type ToolModule = { default: AnyToolDefinition | AnyToolDefinition[] };

export class ToolRegistry {
  private readonly tools = new Map<string, AnyToolDefinition>();

  register(tool: AnyToolDefinition): void {
    if (this.tools.has(tool.name)) {
      throw new Error(`Tool with name ${tool.name} is already registered`);
    }

    this.tools.set(tool.name, tool);
    logger.debug({ tool: tool.name }, 'Registered MCP tool');
  }

  registerMany(tools: Iterable<AnyToolDefinition>): void {
    for (const tool of tools) {
      this.register(tool);
    }
  }

  get(name: string): AnyToolDefinition | undefined {
    return this.tools.get(name);
  }

  list(): AnyToolDefinition[] {
    return Array.from(this.tools.values());
  }

  async loadFromModules(paths: string[]): Promise<AnyToolDefinition[]> {
    const loaded: AnyToolDefinition[] = [];
    for (const modulePath of paths) {
      const url = pathToFileURL(modulePath);
      const module = (await import(url.href)) as ToolModule;
      const exported = Array.isArray(module.default) ? module.default : [module.default];
      exported.forEach((tool) => {
        this.register(tool);
        loaded.push(tool);
      });
    }
    return loaded;
  }
}
