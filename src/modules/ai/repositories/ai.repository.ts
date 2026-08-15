import { Injectable } from '@nestjs/common';
import {
  AiConversation,
  AiMemory,
  AiMessage,
  AiMessageRole,
  Prisma,
} from '../../../generated/prisma/client';
import { BaseRepository } from '../../../common/repositories/base.repository';
import { PrismaService } from '../../../prisma/prisma.service';

export type ConversationWithMessages = AiConversation & {
  messages: AiMessage[];
};

const notDeleted: Prisma.AiConversationWhereInput = { deletedAt: null };

@Injectable()
export class AiConversationRepository extends BaseRepository<
  AiConversation,
  Prisma.AiConversationCreateInput,
  Prisma.AiConversationUpdateInput
> {
  constructor(private readonly prisma: PrismaService) {
    super(AiConversationRepository.name);
  }

  findById(id: string): Promise<AiConversation | null> {
    return this.prisma.aiConversation.findFirst({
      where: { id, ...notDeleted },
    });
  }

  findByIdForUser(
    id: string,
    userId: string,
  ): Promise<AiConversation | null> {
    return this.prisma.aiConversation.findFirst({
      where: { id, userId, ...notDeleted },
    });
  }

  findMany(
    params?: Prisma.AiConversationFindManyArgs,
  ): Promise<AiConversation[]> {
    return this.prisma.aiConversation.findMany(params);
  }

  create(data: Prisma.AiConversationCreateInput): Promise<AiConversation> {
    return this.prisma.aiConversation.create({ data });
  }

  update(
    id: string,
    data: Prisma.AiConversationUpdateInput,
  ): Promise<AiConversation> {
    return this.prisma.aiConversation.update({ where: { id }, data });
  }

  softDelete(id: string): Promise<AiConversation> {
    return this.prisma.aiConversation.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  delete(id: string): Promise<AiConversation> {
    return this.softDelete(id);
  }

  count(params?: Prisma.AiConversationCountArgs): Promise<number> {
    return this.prisma.aiConversation.count(params);
  }

  async findPaginated(params: {
    page: number;
    limit: number;
    userId: string;
    archived?: boolean;
  }): Promise<{ items: AiConversation[]; total: number }> {
    const { page, limit, userId, archived } = params;
    const where: Prisma.AiConversationWhereInput = {
      userId,
      ...notDeleted,
      ...(archived === undefined ? {} : { isArchived: archived }),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.aiConversation.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.aiConversation.count({ where }),
    ]);

    return { items, total };
  }
}

@Injectable()
export class AiMessageRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(data: Prisma.AiMessageCreateInput): Promise<AiMessage> {
    return this.prisma.aiMessage.create({ data });
  }

  listByConversation(
    conversationId: string,
    options?: { limit?: number; before?: Date },
  ): Promise<AiMessage[]> {
    return this.prisma.aiMessage.findMany({
      where: {
        conversationId,
        ...(options?.before ? { createdAt: { lt: options.before } } : {}),
      },
      orderBy: { createdAt: 'asc' },
      ...(options?.limit ? { take: options.limit } : {}),
    });
  }

  async listRecent(
    conversationId: string,
    limit: number,
  ): Promise<AiMessage[]> {
    const rows = await this.prisma.aiMessage.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    return rows.reverse();
  }

  async findPaginated(params: {
    conversationId: string;
    page: number;
    limit: number;
  }): Promise<{ items: AiMessage[]; total: number }> {
    const { conversationId, page, limit } = params;
    const where = { conversationId };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.aiMessage.findMany({
        where,
        orderBy: { createdAt: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.aiMessage.count({ where }),
    ]);

    return { items, total };
  }
}

@Injectable()
export class AiMemoryRepository {
  constructor(private readonly prisma: PrismaService) {}

  findById(id: string): Promise<AiMemory | null> {
    return this.prisma.aiMemory.findUnique({ where: { id } });
  }

  listForUser(
    userId: string,
    conversationId?: string | null,
  ): Promise<AiMemory[]> {
    return this.prisma.aiMemory.findMany({
      where: {
        userId,
        OR: [
          { conversationId: null },
          ...(conversationId ? [{ conversationId }] : []),
        ],
      },
      orderBy: [{ updatedAt: 'desc' }],
    });
  }

  async upsert(params: {
    userId: string;
    conversationId?: string | null;
    key: string;
    value: string;
    source?: string;
  }): Promise<AiMemory> {
    const existing = await this.prisma.aiMemory.findFirst({
      where: {
        userId: params.userId,
        key: params.key,
        conversationId: params.conversationId ?? null,
      },
    });

    if (existing) {
      return this.prisma.aiMemory.update({
        where: { id: existing.id },
        data: {
          value: params.value,
          source: params.source ?? existing.source,
        },
      });
    }

    return this.prisma.aiMemory.create({
      data: {
        key: params.key,
        value: params.value,
        source: params.source ?? 'manual',
        user: { connect: { id: params.userId } },
        ...(params.conversationId
          ? { conversation: { connect: { id: params.conversationId } } }
          : {}),
      },
    });
  }

  delete(id: string): Promise<AiMemory> {
    return this.prisma.aiMemory.delete({ where: { id } });
  }
}

export { AiMessageRole };
