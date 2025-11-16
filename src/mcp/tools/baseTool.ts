import type { z } from 'zod';

export interface ToolExecuteArgs<TInput = unknown> {
  input: TInput;
  context?: Record<string, unknown>;
}

export interface ToolResult<TOutput = unknown> {
  success: boolean;
  data: TOutput;
  metadata?: Record<string, unknown>;
}

export interface ToolDefinition<TInputSchema extends z.ZodTypeAny, TOutput = unknown> {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: TInputSchema;
  execute(args: ToolExecuteArgs<z.infer<TInputSchema>>): Promise<ToolResult<TOutput>>;
}

export type AnyToolDefinition = ToolDefinition<z.ZodTypeAny, unknown>;
