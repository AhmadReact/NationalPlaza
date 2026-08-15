import { Injectable } from '@nestjs/common';
import {
  Prisma,
  WhatsAppConversation,
  WhatsAppConversationStatus,
  WhatsAppMessage,
  WhatsAppMessageDirection,
  WhatsAppMessageStatus,
  WhatsAppMessageType,
  WhatsAppNotification,
  WhatsAppNotificationStatus,
} from '../../../generated/prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  normalizePhoneNumber,
  phoneLookupVariants,
} from '../utils/phone.util';

export type CreateInboundMessageInput = {
  conversationId: string;
  metaMessageId: string;
  messageType: WhatsAppMessageType;
  content: string | null;
  phoneNumber: string;
  metadata?: Prisma.InputJsonValue | null;
  waTimestamp?: Date | null;
};

export type ApplyOutboundStatusInput = {
  metaMessageId: string;
  status: WhatsAppMessageStatus;
  errorCode?: string | null;
  errorMessage?: string | null;
  waTimestamp?: Date | null;
};

const MESSAGE_STATUS_RANK: Record<WhatsAppMessageStatus, number> = {
  [WhatsAppMessageStatus.RECEIVED]: 0,
  [WhatsAppMessageStatus.SENT]: 1,
  [WhatsAppMessageStatus.DELIVERED]: 2,
  [WhatsAppMessageStatus.READ]: 3,
  [WhatsAppMessageStatus.FAILED]: 4,
};

const NOTIFICATION_STATUS_RANK: Record<WhatsAppNotificationStatus, number> = {
  [WhatsAppNotificationStatus.PENDING]: 0,
  [WhatsAppNotificationStatus.SENT]: 1,
  [WhatsAppNotificationStatus.DELIVERED]: 2,
  [WhatsAppNotificationStatus.READ]: 3,
  [WhatsAppNotificationStatus.FAILED]: 4,
};

@Injectable()
export class WhatsAppWebhookRepository {
  constructor(private readonly prisma: PrismaService) {}

  findMessageByMetaId(metaMessageId: string): Promise<WhatsAppMessage | null> {
    return this.prisma.whatsAppMessage.findUnique({
      where: { metaMessageId },
    });
  }

  findConversationByPhone(
    phoneNumber: string,
  ): Promise<WhatsAppConversation | null> {
    return this.prisma.whatsAppConversation.findUnique({
      where: { phoneNumber },
    });
  }

  async findCustomerIdByPhone(phoneNumber: string): Promise<string | null> {
    const variants = phoneLookupVariants(phoneNumber);
    const users = await this.prisma.user.findMany({
      where: {
        deletedAt: null,
        phone: { in: variants },
      },
      select: { id: true, phone: true },
      take: 20,
    });

    for (const user of users) {
      const normalized = normalizePhoneNumber(user.phone);
      if (normalized === phoneNumber) {
        return user.id;
      }
    }

    // Fallback: scan a small set of phones that share the national suffix
    if (phoneNumber.length >= 10) {
      const suffix = phoneNumber.slice(-10);
      const candidates = await this.prisma.user.findMany({
        where: {
          deletedAt: null,
          phone: { contains: suffix },
        },
        select: { id: true, phone: true },
        take: 50,
      });

      for (const user of candidates) {
        const normalized = normalizePhoneNumber(user.phone);
        if (normalized === phoneNumber) {
          return user.id;
        }
      }
    }

    return null;
  }

  async findOrCreateConversation(params: {
    phoneNumber: string;
    displayName?: string | null;
    customerId?: string | null;
  }): Promise<WhatsAppConversation> {
    const existing = await this.findConversationByPhone(params.phoneNumber);
    if (existing) {
      const data: Prisma.WhatsAppConversationUpdateInput = {};

      if (
        params.displayName &&
        params.displayName !== existing.displayName
      ) {
        data.displayName = params.displayName;
      }

      if (params.customerId && !existing.customerId) {
        data.customer = { connect: { id: params.customerId } };
      }

      if (Object.keys(data).length === 0) {
        return existing;
      }

      return this.prisma.whatsAppConversation.update({
        where: { id: existing.id },
        data,
      });
    }

    try {
      return await this.prisma.whatsAppConversation.create({
        data: {
          phoneNumber: params.phoneNumber,
          displayName: params.displayName ?? null,
          status: WhatsAppConversationStatus.OPEN,
          ...(params.customerId
            ? { customer: { connect: { id: params.customerId } } }
            : {}),
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const raced = await this.findConversationByPhone(params.phoneNumber);
        if (raced) {
          return raced;
        }
      }
      throw error;
    }
  }

  /**
   * Insert inbound message idempotently. Returns null when metaMessageId
   * already exists (Meta webhook retry).
   */
  async createInboundMessageIfNew(
    input: CreateInboundMessageInput,
  ): Promise<WhatsAppMessage | null> {
    try {
      return await this.prisma.whatsAppMessage.create({
        data: {
          conversationId: input.conversationId,
          metaMessageId: input.metaMessageId,
          direction: WhatsAppMessageDirection.INBOUND,
          messageType: input.messageType,
          content: input.content,
          status: WhatsAppMessageStatus.RECEIVED,
          phoneNumber: input.phoneNumber,
          metadata: input.metadata ?? undefined,
          waTimestamp: input.waTimestamp ?? undefined,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        return null;
      }
      throw error;
    }
  }

  async applyOutboundMessageStatus(
    input: ApplyOutboundStatusInput,
  ): Promise<WhatsAppMessage | null> {
    const existing = await this.findMessageByMetaId(input.metaMessageId);
    if (!existing) {
      return null;
    }

    if (!this.shouldAdvanceMessageStatus(existing.status, input.status)) {
      return existing;
    }

    return this.prisma.whatsAppMessage.update({
      where: { id: existing.id },
      data: {
        status: input.status,
        errorCode:
          input.status === WhatsAppMessageStatus.FAILED
            ? (input.errorCode ?? existing.errorCode)
            : existing.errorCode,
        errorMessage:
          input.status === WhatsAppMessageStatus.FAILED
            ? (input.errorMessage ?? existing.errorMessage)
            : existing.errorMessage,
        waTimestamp: input.waTimestamp ?? existing.waTimestamp,
      },
    });
  }

  async applyNotificationStatusByMessageId(params: {
    messageId: string;
    status: WhatsAppNotificationStatus;
    errorMessage?: string | null;
  }): Promise<WhatsAppNotification | null> {
    const notifications = await this.prisma.whatsAppNotification.findMany({
      where: { messageId: params.messageId },
      take: 5,
    });

    if (notifications.length === 0) {
      return null;
    }

    let updated: WhatsAppNotification | null = null;

    for (const notification of notifications) {
      if (
        !this.shouldAdvanceNotificationStatus(
          notification.status,
          params.status,
        )
      ) {
        updated = notification;
        continue;
      }

      updated = await this.prisma.whatsAppNotification.update({
        where: { id: notification.id },
        data: {
          status: params.status,
          errorMessage:
            params.status === WhatsAppNotificationStatus.FAILED
              ? (params.errorMessage ?? notification.errorMessage)
              : notification.errorMessage,
        },
      });
    }

    return updated;
  }

  private shouldAdvanceMessageStatus(
    current: WhatsAppMessageStatus,
    next: WhatsAppMessageStatus,
  ): boolean {
    if (next === WhatsAppMessageStatus.FAILED) {
      return current !== WhatsAppMessageStatus.FAILED;
    }
    if (current === WhatsAppMessageStatus.FAILED) {
      return false;
    }
    return MESSAGE_STATUS_RANK[next] > MESSAGE_STATUS_RANK[current];
  }

  private shouldAdvanceNotificationStatus(
    current: WhatsAppNotificationStatus,
    next: WhatsAppNotificationStatus,
  ): boolean {
    if (next === WhatsAppNotificationStatus.FAILED) {
      return current !== WhatsAppNotificationStatus.FAILED;
    }
    if (current === WhatsAppNotificationStatus.FAILED) {
      return false;
    }
    return NOTIFICATION_STATUS_RANK[next] > NOTIFICATION_STATUS_RANK[current];
  }
}
