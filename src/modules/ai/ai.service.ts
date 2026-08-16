import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AiConversation,
  AiMemory,
  AiMessage,
  AiMessageRole,
} from '../../generated/prisma/client';
import { ApiResponse } from '../../common/response/api-response.helper';
import { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface';
import {
  AiConversationResponseDto,
  AiMemoryResponseDto,
  AiMessageResponseDto,
  ChatResponseDto,
  CreateConversationDto,
  QueryConversationsDto,
  QueryMessagesDto,
  SendMessageDto,
  UpdateConversationDto,
  UpsertMemoryDto,
} from './dto/ai.dto';
import {
  AiChatInputMessage,
  OpenAiResponsesService,
} from './openai-responses.service';
import {
  AiConversationRepository,
  AiMemoryRepository,
  AiMessageRepository,
} from './repositories/ai.repository';
import { ProductSearchToolService } from './tools/product-search.service';
import {
  ProductSearchToolInput,
  ProductSearchToolOutput,
} from './tools/product-search.tool';

@Injectable()
export class AiService {
  constructor(
    private readonly conversationRepository: AiConversationRepository,
    private readonly messageRepository: AiMessageRepository,
    private readonly memoryRepository: AiMemoryRepository,
    private readonly openAi: OpenAiResponsesService,
    private readonly productSearchTool: ProductSearchToolService,
  ) {}

  async searchProducts(dto: ProductSearchToolInput) {
    const result = await this.productSearchTool.search(dto);
    return ApiResponse.success(
      result,
      'Relevant products fetched successfully',
    );
  }

  async createConversation(
    user: AuthenticatedUser,
    dto: CreateConversationDto,
  ) {
    const conversation = await this.conversationRepository.create({
      title: dto.title?.trim() || null,
      model: this.openAi.model,
      user: { connect: { id: user.id } },
    });

    return ApiResponse.created(
      this.toConversationResponse(conversation),
      'Conversation created successfully',
    );
  }

  async listConversations(
    user: AuthenticatedUser,
    query: QueryConversationsDto = {},
  ) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const { items, total } = await this.conversationRepository.findPaginated({
      page,
      limit,
      userId: user.id,
      archived: query.archived,
    });

    return ApiResponse.paginated(
      items.map((item) => this.toConversationResponse(item)),
      { page, limit, total },
      'Conversations fetched successfully',
    );
  }

  async getConversation(user: AuthenticatedUser, conversationId: string) {
    const conversation = await this.requireConversation(
      conversationId,
      user.id,
    );
    return ApiResponse.success(
      this.toConversationResponse(conversation),
      'Conversation fetched successfully',
    );
  }

  async updateConversation(
    user: AuthenticatedUser,
    conversationId: string,
    dto: UpdateConversationDto,
  ) {
    await this.requireConversation(conversationId, user.id);
    const conversation = await this.conversationRepository.update(
      conversationId,
      {
        ...(dto.title !== undefined
          ? { title: dto.title?.trim() || null }
          : {}),
        ...(dto.isArchived !== undefined ? { isArchived: dto.isArchived } : {}),
      },
    );

    return ApiResponse.updated(
      this.toConversationResponse(conversation),
      'Conversation updated successfully',
    );
  }

  async deleteConversation(user: AuthenticatedUser, conversationId: string) {
    await this.requireConversation(conversationId, user.id);
    await this.conversationRepository.softDelete(conversationId);
    return ApiResponse.deleted('Conversation deleted successfully');
  }

  async listMessages(
    user: AuthenticatedUser,
    conversationId: string,
    query: QueryMessagesDto = {},
  ) {
    await this.requireConversation(conversationId, user.id);
    const page = query.page ?? 1;
    const limit = query.limit ?? 50;
    const { items, total } = await this.messageRepository.findPaginated({
      conversationId,
      page,
      limit,
    });

    return ApiResponse.paginated(
      items.map((item) => this.toMessageResponse(item)),
      { page, limit, total },
      'Messages fetched successfully',
    );
  }

  async sendMessage(
    user: AuthenticatedUser,
    conversationId: string,
    dto: SendMessageDto,
  ): Promise<ReturnType<typeof ApiResponse.created<ChatResponseDto>>> {
    const conversation = await this.requireConversation(
      conversationId,
      user.id,
    );
    const content = dto.content.trim();
    if (!content) {
      throw new BadRequestException('Message content is required');
    }

    const userMessage = await this.messageRepository.create({
      role: AiMessageRole.USER,
      content,
      conversation: { connect: { id: conversationId } },
    });

    if (dto.remember) {
      await this.maybeStoreMemoryFromUser(user.id, conversationId, content);
    }

    const { input, instructions } = await this.buildModelInput(
      user.id,
      conversationId,
      content,
    );

    const completion = await this.openAi.createResponse({
      input,
      instructions,
      previousResponseId: conversation.lastResponseId,
      enableTools: true,
    });

    const assistantMessage = await this.messageRepository.create({
      role: AiMessageRole.ASSISTANT,
      content: completion.text,
      responseId: completion.responseId,
      inputTokens: completion.inputTokens,
      outputTokens: completion.outputTokens,
      metadata:
        completion.toolCalls.length > 0
          ? { toolCalls: completion.toolCalls }
          : undefined,
      conversation: { connect: { id: conversationId } },
    });

    const updated = await this.conversationRepository.update(conversationId, {
      lastResponseId: completion.responseId,
      model: completion.model,
      title:
        conversation.title ||
        content.slice(0, 80) + (content.length > 80 ? '…' : ''),
    });

    return ApiResponse.created(
      {
        userMessage: this.toMessageResponse(userMessage),
        assistantMessage: this.toMessageResponse(assistantMessage),
        conversation: this.toConversationResponse(updated),
      },
      'Message sent successfully',
    );
  }

  async *streamMessage(
    user: AuthenticatedUser,
    conversationId: string,
    dto: SendMessageDto,
  ): AsyncGenerator<Record<string, unknown>> {
    const conversation = await this.requireConversation(
      conversationId,
      user.id,
    );
    const content = dto.content.trim();
    if (!content) {
      throw new BadRequestException('Message content is required');
    }

    const userMessage = await this.messageRepository.create({
      role: AiMessageRole.USER,
      content,
      conversation: { connect: { id: conversationId } },
    });

    yield {
      event: 'user_message',
      data: this.toMessageResponse(userMessage),
    };

    if (dto.remember) {
      await this.maybeStoreMemoryFromUser(user.id, conversationId, content);
    }

    const { input, instructions } = await this.buildModelInput(
      user.id,
      conversationId,
      content,
    );

    let assistantText = '';
    let completionMeta: {
      responseId: string;
      inputTokens: number | null;
      outputTokens: number | null;
      model: string;
    } | null = null;

    const streamedToolCalls: Array<{
      name: string;
      callId: string;
      arguments: string;
      output: string;
    }> = [];

    try {
      for await (const chunk of this.openAi.streamResponse({
        input,
        instructions,
        previousResponseId: conversation.lastResponseId,
        enableTools: true,
      })) {
        if (chunk.type === 'tool_call') {
          yield { event: 'tool_call', data: chunk.call };
        }
        if (chunk.type === 'tool_result') {
          streamedToolCalls.push({
            name: chunk.call.name,
            callId: chunk.call.callId,
            arguments: '',
            output: chunk.call.output,
          });
          let products: ProductSearchToolOutput['products'] | undefined;
          try {
            const parsed = JSON.parse(
              chunk.call.output,
            ) as ProductSearchToolOutput;
            products = parsed.products;
          } catch {
            products = undefined;
          }
          yield {
            event: 'tool_result',
            data: {
              name: chunk.call.name,
              callId: chunk.call.callId,
              products,
            },
          };
        }
        if (chunk.type === 'delta') {
          assistantText += chunk.text;
          yield { event: 'delta', data: { text: chunk.text } };
        }
        if (chunk.type === 'completed') {
          completionMeta = {
            responseId: chunk.result.responseId,
            inputTokens: chunk.result.inputTokens,
            outputTokens: chunk.result.outputTokens,
            model: chunk.result.model,
          };
          if (!assistantText && chunk.result.text) {
            assistantText = chunk.result.text;
          }
          if (chunk.result.toolCalls.length > 0) {
            streamedToolCalls.splice(
              0,
              streamedToolCalls.length,
              ...chunk.result.toolCalls,
            );
          }
        }
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Streaming failed';
      yield { event: 'error', data: { message } };
      return;
    }

    const assistantMessage = await this.messageRepository.create({
      role: AiMessageRole.ASSISTANT,
      content: assistantText,
      responseId: completionMeta?.responseId ?? null,
      inputTokens: completionMeta?.inputTokens ?? null,
      outputTokens: completionMeta?.outputTokens ?? null,
      metadata:
        streamedToolCalls.length > 0
          ? { toolCalls: streamedToolCalls }
          : undefined,
      conversation: { connect: { id: conversationId } },
    });

    const updated = await this.conversationRepository.update(conversationId, {
      lastResponseId: completionMeta?.responseId ?? conversation.lastResponseId,
      model: completionMeta?.model ?? conversation.model,
      title:
        conversation.title ||
        content.slice(0, 80) + (content.length > 80 ? '…' : ''),
    });

    yield {
      event: 'assistant_message',
      data: this.toMessageResponse(assistantMessage),
    };
    yield {
      event: 'done',
      data: {
        conversation: this.toConversationResponse(updated),
      },
    };
  }

  async listMemories(user: AuthenticatedUser, conversationId?: string) {
    if (conversationId) {
      await this.requireConversation(conversationId, user.id);
    }
    const memories = await this.memoryRepository.listForUser(
      user.id,
      conversationId,
    );
    return ApiResponse.success(
      memories.map((item) => this.toMemoryResponse(item)),
      'Memories fetched successfully',
    );
  }

  async upsertMemory(
    user: AuthenticatedUser,
    dto: UpsertMemoryDto,
    conversationId?: string,
  ) {
    if (dto.conversationScoped) {
      if (!conversationId) {
        throw new BadRequestException(
          'conversationId is required for conversation-scoped memory',
        );
      }
      await this.requireConversation(conversationId, user.id);
    }

    const memory = await this.memoryRepository.upsert({
      userId: user.id,
      conversationId: dto.conversationScoped ? conversationId : null,
      key: dto.key.trim().toLowerCase(),
      value: dto.value.trim(),
      source: 'manual',
    });

    return ApiResponse.updated(
      this.toMemoryResponse(memory),
      'Memory saved successfully',
    );
  }

  async deleteMemory(user: AuthenticatedUser, memoryId: string) {
    const memory = await this.memoryRepository.findById(memoryId);
    if (!memory || memory.userId !== user.id) {
      throw new NotFoundException('Memory not found');
    }
    await this.memoryRepository.delete(memoryId);
    return ApiResponse.deleted('Memory deleted successfully');
  }

  private async buildModelInput(
    userId: string,
    conversationId: string,
    latestUserContent: string,
  ): Promise<{ input: AiChatInputMessage[]; instructions: string }> {
    const [history, memories] = await Promise.all([
      this.messageRepository.listRecent(
        conversationId,
        this.openAi.historyLimit,
      ),
      this.memoryRepository.listForUser(userId, conversationId),
    ]);

    const memoryBlock =
      memories.length > 0
        ? `Known context about this customer:\n${memories
            .map((m) => `- ${m.key}: ${m.value}`)
            .join('\n')}`
        : 'No stored customer context yet.';

    const instructions = `${this.openAi.systemInstructions}

You have a product_search tool for live catalog lookup. Prefer calling it when recommending products. Use budget, category, brand, and keywords filters when the customer provides them.

${memoryBlock}`;

    // Exclude the just-saved latest user message from history duplication
    // by rebuilding from prior turns + current user turn once.
    const prior = history.filter(
      (msg) =>
        !(
          msg.role === AiMessageRole.USER &&
          msg.content === latestUserContent &&
          msg === history[history.length - 1]
        ),
    );

    const input: AiChatInputMessage[] = [
      ...prior.map((msg) => ({
        role: this.toOpenAiRole(msg.role),
        content: msg.content,
      })),
      { role: 'user' as const, content: latestUserContent },
    ];

    return { input, instructions };
  }

  private toOpenAiRole(
    role: AiMessageRole,
  ): 'user' | 'assistant' | 'system' | 'developer' {
    if (role === AiMessageRole.ASSISTANT) return 'assistant';
    if (role === AiMessageRole.SYSTEM) return 'developer';
    return 'user';
  }

  private async maybeStoreMemoryFromUser(
    userId: string,
    conversationId: string,
    content: string,
  ): Promise<void> {
    const budgetMatch = content.match(/under\s*\$?\s*(\d[\d,]*)/i);
    if (budgetMatch) {
      await this.memoryRepository.upsert({
        userId,
        conversationId,
        key: 'budget',
        value: `Under $${budgetMatch[1].replace(/,/g, '')}`,
        source: 'extracted',
      });
    }
  }

  private async requireConversation(
    conversationId: string,
    userId: string,
  ): Promise<AiConversation> {
    const conversation = await this.conversationRepository.findByIdForUser(
      conversationId,
      userId,
    );
    if (!conversation) {
      throw new NotFoundException('Conversation not found');
    }
    return conversation;
  }

  private toConversationResponse(
    conversation: AiConversation,
  ): AiConversationResponseDto {
    return {
      id: conversation.id,
      userId: conversation.userId,
      title: conversation.title,
      summary: conversation.summary,
      model: conversation.model,
      isArchived: conversation.isArchived,
      createdAt: conversation.createdAt,
      updatedAt: conversation.updatedAt,
    };
  }

  private toMessageResponse(message: AiMessage): AiMessageResponseDto {
    return {
      id: message.id,
      conversationId: message.conversationId,
      role: message.role,
      content: message.content,
      responseId: message.responseId,
      inputTokens: message.inputTokens,
      outputTokens: message.outputTokens,
      createdAt: message.createdAt,
    };
  }

  private toMemoryResponse(memory: AiMemory): AiMemoryResponseDto {
    return {
      id: memory.id,
      key: memory.key,
      value: memory.value,
      source: memory.source,
      conversationId: memory.conversationId,
      createdAt: memory.createdAt,
      updatedAt: memory.updatedAt,
    };
  }
}
