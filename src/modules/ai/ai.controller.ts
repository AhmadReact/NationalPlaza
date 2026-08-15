import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { SkipTransform } from '../../common/decorators/skip-transform.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface';
import { AiService } from './ai.service';
import {
  CreateConversationDto,
  QueryConversationsDto,
  QueryMessagesDto,
  ProductSearchDto,
  SendMessageDto,
  UpdateConversationDto,
  UpsertMemoryDto,
} from './dto/ai.dto';

@ApiTags('AI Sales Assistant')
@ApiBearerAuth()
@Controller('ai')
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Post('tools/product-search')
  @ApiOperation({
    summary: 'Product Search Tool',
    description:
      'Search relevant catalog products by budget, category, brand, and keywords. Also available to the assistant via OpenAI function calling (`product_search`).',
  })
  productSearch(@Body() dto: ProductSearchDto) {
    return this.aiService.searchProducts(dto);
  }
  @Post('conversations')
  @ApiOperation({ summary: 'Create a new AI conversation' })
  createConversation(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateConversationDto,
  ) {
    return this.aiService.createConversation(user, dto);
  }

  @Get('conversations')
  @ApiOperation({ summary: 'List conversation history' })
  listConversations(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QueryConversationsDto,
  ) {
    return this.aiService.listConversations(user, query);
  }

  @Get('conversations/:id')
  @ApiOperation({ summary: 'Get a conversation' })
  getConversation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.aiService.getConversation(user, id);
  }

  @Patch('conversations/:id')
  @ApiOperation({ summary: 'Update conversation title or archive flag' })
  updateConversation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateConversationDto,
  ) {
    return this.aiService.updateConversation(user, id, dto);
  }

  @Delete('conversations/:id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Soft-delete a conversation' })
  deleteConversation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.aiService.deleteConversation(user, id);
  }

  @Get('conversations/:id/messages')
  @ApiOperation({ summary: 'List messages in a conversation' })
  listMessages(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: QueryMessagesDto,
  ) {
    return this.aiService.listMessages(user, id, query);
  }

  @Post('conversations/:id/messages')
  @ApiOperation({
    summary: 'Send a message (non-streaming, OpenAI Responses API)',
  })
  sendMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SendMessageDto,
  ) {
    return this.aiService.sendMessage(user, id, dto);
  }

  @Post('conversations/:id/messages/stream')
  @SkipTransform()
  @ApiProduces('text/event-stream')
  @ApiOperation({
    summary: 'Send a message with SSE streaming (OpenAI Responses API)',
    description:
      'Events: user_message, tool_call, tool_result, delta, assistant_message, done, error. Each SSE data payload is JSON.',
  })
  async streamMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SendMessageDto,
    @Res() res: Response,
  ): Promise<void> {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    try {
      for await (const payload of this.aiService.streamMessage(user, id, dto)) {
        res.write(`event: ${String(payload.event)}\n`);
        res.write(`data: ${JSON.stringify(payload.data)}\n\n`);
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Stream failed';
      res.write(`event: error\n`);
      res.write(`data: ${JSON.stringify({ message })}\n\n`);
    } finally {
      res.end();
    }
  }

  @Get('memories')
  @ApiOperation({ summary: 'List global context memories for the current user' })
  listMemories(@CurrentUser() user: AuthenticatedUser) {
    return this.aiService.listMemories(user);
  }

  @Get('conversations/:id/memories')
  @ApiOperation({
    summary: 'List global + conversation-scoped context memories',
  })
  listConversationMemories(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.aiService.listMemories(user, id);
  }

  @Post('memories')
  @ApiOperation({ summary: 'Create or update a global context memory' })
  upsertMemory(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpsertMemoryDto,
  ) {
    return this.aiService.upsertMemory(user, {
      ...dto,
      conversationScoped: false,
    });
  }

  @Post('conversations/:id/memories')
  @ApiOperation({ summary: 'Create or update a conversation-scoped memory' })
  upsertConversationMemory(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpsertMemoryDto,
  ) {
    return this.aiService.upsertMemory(
      user,
      { ...dto, conversationScoped: true },
      id,
    );
  }

  @Delete('memories/:memoryId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete a context memory' })
  deleteMemory(
    @CurrentUser() user: AuthenticatedUser,
    @Param('memoryId', ParseUUIDPipe) memoryId: string,
  ) {
    return this.aiService.deleteMemory(user, memoryId);
  }
}
