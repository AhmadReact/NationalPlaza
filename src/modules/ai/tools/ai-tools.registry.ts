import { Injectable, Logger } from '@nestjs/common';
import type { FunctionTool } from 'openai/resources/responses/responses';
import {
  PRODUCT_SEARCH_TOOL_NAME,
  ProductSearchToolInput,
  productSearchToolDefinition,
} from './product-search.tool';
import { ProductSearchToolService } from './product-search.service';

export type AiToolCall = {
  name: string;
  callId: string;
  arguments: string;
};

@Injectable()
export class AiToolsRegistry {
  private readonly logger = new Logger(AiToolsRegistry.name);

  constructor(
    private readonly productSearchTool: ProductSearchToolService,
  ) {}

  getToolDefinitions(): FunctionTool[] {
    return [productSearchToolDefinition];
  }

  async execute(call: AiToolCall): Promise<string> {
    try {
      if (call.name === PRODUCT_SEARCH_TOOL_NAME) {
        const args = this.parseArgs<ProductSearchToolInput>(call.arguments);
        const result = await this.productSearchTool.search(args);
        return JSON.stringify(result);
      }

      return JSON.stringify({
        error: `Unknown tool: ${call.name}`,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Tool execution failed';
      this.logger.warn(`Tool ${call.name} failed: ${message}`);
      return JSON.stringify({ error: message });
    }
  }

  private parseArgs<T>(raw: string): T {
    if (!raw?.trim()) {
      return {} as T;
    }
    return JSON.parse(raw) as T;
  }
}
