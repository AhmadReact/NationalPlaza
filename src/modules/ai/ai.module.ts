import { Module } from '@nestjs/common';
import { ProductsModule } from '../products/products.module';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';
import { OpenAiResponsesService } from './openai-responses.service';
import {
  AiConversationRepository,
  AiMemoryRepository,
  AiMessageRepository,
} from './repositories/ai.repository';
import { AiToolsRegistry } from './tools/ai-tools.registry';
import { ProductSearchToolService } from './tools/product-search.service';

@Module({
  imports: [ProductsModule],
  controllers: [AiController],
  providers: [
    AiService,
    OpenAiResponsesService,
    AiToolsRegistry,
    ProductSearchToolService,
    AiConversationRepository,
    AiMessageRepository,
    AiMemoryRepository,
  ],
  exports: [AiService, OpenAiResponsesService, ProductSearchToolService],
})
export class AiModule {}
