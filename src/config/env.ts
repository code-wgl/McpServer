import { config as loadEnv } from 'dotenv';
import { z } from 'zod';

loadEnv();

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    OPENAI_API_KEY: z.string().min(1, 'OPENAI_API_KEY is required').optional(),
    OPENAI_BASE_URL: z.string().url().default('https://api.openai.com/v1'),
  OPENAI_TIMEOUT_MS: z.coerce.number().int().positive().default(20000),
    MCP_SERVER_NAME: z.string().default('mcp-server'),
    MCP_PORT: z.coerce.number().int().positive().default(7337),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
    MCP_TOOL_MODULES: z.string().optional(),
  })
  .superRefine((value, ctx) => {
    if (!value.OPENAI_API_KEY && value.NODE_ENV === 'production') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'OPENAI_API_KEY is required when NODE_ENV=production',
        path: ['OPENAI_API_KEY'],
      });
    }
  });

export type Env = z.infer<typeof envSchema>;

export const env: Env = envSchema.parse(process.env);
