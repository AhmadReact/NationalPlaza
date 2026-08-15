import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import type {
  FunctionTool,
  Response as OpenAIResponse,
  ResponseFunctionToolCall,
  ResponseInputItem,
} from 'openai/resources/responses/responses';
import { AiToolsRegistry, AiToolCall } from './tools/ai-tools.registry';

export type AiChatInputMessage = {
  role: 'user' | 'assistant' | 'system' | 'developer';
  content: string;
};

export type AiCompletionResult = {
  text: string;
  responseId: string;
  inputTokens: number | null;
  outputTokens: number | null;
  model: string;
  toolCalls: Array<{
    name: string;
    callId: string;
    arguments: string;
    output: string;
  }>;
};

type CreateParams = {
  input: AiChatInputMessage[] | ResponseInputItem[];
  instructions?: string;
  previousResponseId?: string | null;
  tools?: FunctionTool[];
  enableTools?: boolean;
};

const MAX_TOOL_ROUNDS = 4;

@Injectable()
export class OpenAiResponsesService {
  private readonly logger = new Logger(OpenAiResponsesService.name);
  private readonly client: OpenAI | null;
  readonly model: string;
  readonly systemInstructions: string;
  readonly historyLimit: number;

  constructor(
    private readonly configService: ConfigService,
    private readonly toolsRegistry: AiToolsRegistry,
  ) {
    const apiKey = this.configService.get<string>('openai.apiKey');
    this.model =
      this.configService.get<string>('openai.model') ?? 'gpt-4.1-mini';
    this.systemInstructions =
      this.configService.get<string>('openai.systemPrompt') ??
      'You are a helpful electronics store sales assistant. Help customers find products, compare options, and answer order questions. Be concise and friendly.';
    this.historyLimit =
      this.configService.get<number>('openai.historyLimit') ?? 20;

    if (apiKey) {
      this.client = new OpenAI({ apiKey });
    } else {
      this.client = null;
      this.logger.warn(
        'OPENAI_API_KEY not set — AI chat will return a development stub response',
      );
    }
  }

  isConfigured(): boolean {
    return Boolean(this.client);
  }

  async createResponse(params: CreateParams): Promise<AiCompletionResult> {
    if (!this.client) {
      return this.stubCompletion(params.input as AiChatInputMessage[]);
    }

    const tools = params.enableTools
      ? (params.tools ?? this.toolsRegistry.getToolDefinitions())
      : undefined;

    let response = await this.client.responses.create({
      model: this.model,
      instructions: params.instructions ?? this.systemInstructions,
      input: params.input as OpenAI.Responses.ResponseCreateParams['input'],
      ...(tools ? { tools, tool_choice: 'auto' as const } : {}),
      ...(params.previousResponseId
        ? { previous_response_id: params.previousResponseId }
        : {}),
    });

    const toolCalls: AiCompletionResult['toolCalls'] = [];
    let rounds = 0;

    while (tools && rounds < MAX_TOOL_ROUNDS) {
      const pending = this.extractFunctionCalls(response);
      if (pending.length === 0) {
        break;
      }

      const outputs: ResponseInputItem[] = [];
      for (const call of pending) {
        const output = await this.toolsRegistry.execute(call);
        toolCalls.push({
          name: call.name,
          callId: call.callId,
          arguments: call.arguments,
          output,
        });
        outputs.push({
          type: 'function_call_output',
          call_id: call.callId,
          output,
        });
      }

      rounds += 1;
      response = await this.client.responses.create({
        model: this.model,
        previous_response_id: response.id,
        input: outputs,
        tools,
        tool_choice: 'auto',
      });
    }

    return this.toResult(response, toolCalls);
  }

  /**
   * Runs the tool loop, yields tool events, then streams final assistant text.
   * When tools are used, final text is chunked after the completed Responses turn.
   */
  async *streamResponse(params: CreateParams): AsyncGenerator<
    | {
        type: 'tool_call';
        call: { name: string; callId: string; arguments: string };
      }
    | {
        type: 'tool_result';
        call: { name: string; callId: string; output: string };
      }
    | { type: 'delta'; text: string }
    | { type: 'completed'; result: AiCompletionResult }
  > {
    if (!this.client) {
      const stub = await this.stubCompletion(
        params.input as AiChatInputMessage[],
      );
      for (const call of stub.toolCalls) {
        yield {
          type: 'tool_call',
          call: {
            name: call.name,
            callId: call.callId,
            arguments: call.arguments,
          },
        };
        yield {
          type: 'tool_result',
          call: {
            name: call.name,
            callId: call.callId,
            output: call.output,
          },
        };
      }
      const chunkSize = 12;
      for (let i = 0; i < stub.text.length; i += chunkSize) {
        yield { type: 'delta', text: stub.text.slice(i, i + chunkSize) };
      }
      yield { type: 'completed', result: stub };
      return;
    }

    const tools = params.enableTools
      ? (params.tools ?? this.toolsRegistry.getToolDefinitions())
      : undefined;

    if (!tools) {
      yield* this.streamTextOnly(params);
      return;
    }

    let response = await this.client.responses.create({
      model: this.model,
      instructions: params.instructions ?? this.systemInstructions,
      input: params.input as OpenAI.Responses.ResponseCreateParams['input'],
      tools,
      tool_choice: 'auto',
      ...(params.previousResponseId
        ? { previous_response_id: params.previousResponseId }
        : {}),
    });

    const toolCalls: AiCompletionResult['toolCalls'] = [];
    let rounds = 0;

    while (rounds < MAX_TOOL_ROUNDS) {
      const pending = this.extractFunctionCalls(response);
      if (pending.length === 0) {
        break;
      }

      const outputs: ResponseInputItem[] = [];
      for (const call of pending) {
        yield {
          type: 'tool_call',
          call: {
            name: call.name,
            callId: call.callId,
            arguments: call.arguments,
          },
        };
        const output = await this.toolsRegistry.execute(call);
        toolCalls.push({
          name: call.name,
          callId: call.callId,
          arguments: call.arguments,
          output,
        });
        yield {
          type: 'tool_result',
          call: {
            name: call.name,
            callId: call.callId,
            output,
          },
        };
        outputs.push({
          type: 'function_call_output',
          call_id: call.callId,
          output,
        });
      }

      rounds += 1;
      response = await this.client.responses.create({
        model: this.model,
        previous_response_id: response.id,
        input: outputs,
        tools,
        tool_choice: 'auto',
      });
    }

    const result = this.toResult(response, toolCalls);
    const chunkSize = 24;
    for (let i = 0; i < result.text.length; i += chunkSize) {
      yield { type: 'delta', text: result.text.slice(i, i + chunkSize) };
    }
    yield { type: 'completed', result };
  }

  requireClient(): OpenAI {
    if (!this.client) {
      throw new ServiceUnavailableException(
        'OpenAI is not configured. Set OPENAI_API_KEY.',
      );
    }
    return this.client;
  }

  private async *streamTextOnly(params: CreateParams): AsyncGenerator<
    | { type: 'delta'; text: string }
    | { type: 'completed'; result: AiCompletionResult }
  > {
    const stream = await this.requireClient().responses.create({
      model: this.model,
      instructions: params.instructions ?? this.systemInstructions,
      input: params.input as OpenAI.Responses.ResponseCreateParams['input'],
      stream: true,
      ...(params.previousResponseId
        ? { previous_response_id: params.previousResponseId }
        : {}),
    });

    let fullText = '';
    let finalResponse: OpenAIResponse | null = null;

    for await (const event of stream) {
      if (event.type === 'response.output_text.delta') {
        const delta = event.delta ?? '';
        if (delta) {
          fullText += delta;
          yield { type: 'delta', text: delta };
        }
      }

      if (event.type === 'response.completed') {
        finalResponse = event.response;
      }
    }

    if (finalResponse) {
      yield { type: 'completed', result: this.toResult(finalResponse) };
      return;
    }

    yield {
      type: 'completed',
      result: {
        text: fullText,
        responseId: `local-${Date.now()}`,
        inputTokens: null,
        outputTokens: null,
        model: this.model,
        toolCalls: [],
      },
    };
  }

  private extractFunctionCalls(response: OpenAIResponse): AiToolCall[] {
    return (response.output ?? [])
      .filter(
        (item): item is ResponseFunctionToolCall =>
          item.type === 'function_call',
      )
      .map((item) => ({
        name: item.name,
        callId: item.call_id,
        arguments: item.arguments,
      }));
  }

  private toResult(
    response: OpenAIResponse,
    toolCalls: AiCompletionResult['toolCalls'] = [],
  ): AiCompletionResult {
    return {
      text: response.output_text?.trim() || '',
      responseId: response.id,
      inputTokens: response.usage?.input_tokens ?? null,
      outputTokens: response.usage?.output_tokens ?? null,
      model: response.model,
      toolCalls,
    };
  }

  private async stubCompletion(
    input: AiChatInputMessage[],
  ): Promise<AiCompletionResult> {
    const lastUser = [...input].reverse().find((item) => item.role === 'user');
    const question = lastUser?.content?.slice(0, 120) || 'your question';

    let toolCalls: AiCompletionResult['toolCalls'] = [];
    let productHint = '';
    if (lastUser?.content) {
      try {
        const callId = `stub-call-${Date.now()}`;
        const args = JSON.stringify({
          budget: this.extractBudget(lastUser.content),
          category: null,
          brand: null,
          keywords: lastUser.content.slice(0, 120),
          limit: 5,
        });
        const output = await this.toolsRegistry.execute({
          name: 'product_search',
          callId,
          arguments: args,
        });
        const parsed = JSON.parse(output) as {
          products?: Array<{ name: string; effectivePrice: number }>;
        };
        if (parsed.products?.length) {
          toolCalls = [
            {
              name: 'product_search',
              callId,
              arguments: args,
              output,
            },
          ];
          productHint = `\n\nRelevant products:\n${parsed.products
            .map(
              (product, index) =>
                `${index + 1}. ${product.name} — $${product.effectivePrice}`,
            )
            .join('\n')}`;
        }
      } catch {
        // ignore stub tool failures
      }
    }

    const text = `Thanks for asking about "${question}". (AI stub — set OPENAI_API_KEY to enable the OpenAI Responses API.) I can help with product recommendations, comparisons, and order questions.${productHint}`;

    return {
      text,
      responseId: `stub-${Date.now()}`,
      inputTokens: null,
      outputTokens: null,
      model: this.model,
      toolCalls,
    };
  }

  private extractBudget(content: string): number | null {
    const match = content.match(
      /(?:under|below|max|budget(?:\s*(?:of|is|:))?)\s*\$?\s*(\d[\d,]*(?:\.\d+)?)/i,
    );
    if (!match) {
      return null;
    }
    const value = Number(match[1].replace(/,/g, ''));
    return Number.isFinite(value) ? value : null;
  }
}
