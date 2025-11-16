import OpenAI from 'openai';
import type { ChatCompletionMessageParam } from 'openai/resources/index.mjs';

import { env } from '../config/env.js';
import { logger } from '../logger.js';

export interface ChatCompletionRequest {
  model: string;
  messages: ChatCompletionMessageParam[];
  temperature?: number;
  maxTokens?: number;
}

export interface ChatCompletionResult {
  content: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface LLMProvider {
  chat(request: ChatCompletionRequest): Promise<ChatCompletionResult>;
}

export class OpenAIClient implements LLMProvider {
  private readonly client: OpenAI;

  constructor(clientInstance?: OpenAI) {
    if (clientInstance) {
      this.client = clientInstance;
      return;
    }

    if (!env.OPENAI_API_KEY) {
      throw new Error('OPENAI_API_KEY is required to instantiate OpenAIClient');
    }

    this.client = new OpenAI({
      apiKey: env.OPENAI_API_KEY,
      baseURL: env.OPENAI_BASE_URL,
      timeout: env.OPENAI_TIMEOUT_MS,
    });
  }

  async chat({ model, messages, temperature, maxTokens }: ChatCompletionRequest): Promise<ChatCompletionResult> {
    logger.debug({ model, temperature, maxTokens }, 'Dispatching chat completion');

    try {
      const response = await this.client.chat.completions.create({
        model,
        messages,
        temperature,
        max_tokens: maxTokens,
      });

      const choice = response.choices.at(0);

      if (!choice || !choice.message.content) {
        throw new Error('OpenAI returned an empty response');
      }

      const usage = response.usage ?? { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 };

      return {
        content: typeof choice.message.content === 'string' ? choice.message.content : JSON.stringify(choice.message.content),
        promptTokens: usage.prompt_tokens,
        completionTokens: usage.completion_tokens,
        totalTokens: usage.total_tokens,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown OpenAI error';
      throw new Error(`OpenAI request failed: ${message}`);
    }
  }
}
