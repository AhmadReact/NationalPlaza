import { Injectable } from '@nestjs/common';
import {
  Prisma,
  WhatsAppEventType,
  WhatsAppNotification,
  WhatsAppNotificationStatus,
} from '../../../generated/prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  OrderNotificationPayload,
  toOrderNotificationPayload,
} from '../../orders/events/order.events';

export type CreateWhatsAppNotificationInput = {
  orderId: string;
  customerId?: string | null;
  phoneNumber: string;
  eventType: WhatsAppEventType;
  templateName: string;
};

const notificationOrderInclude = {
  order: {
    select: { orderNumber: true },
  },
} satisfies Prisma.WhatsAppNotificationInclude;

export type WhatsAppNotificationWithOrder = WhatsAppNotification & {
  order: { orderNumber: string };
};

@Injectable()
export class WhatsAppNotificationRepository {
  constructor(private readonly prisma: PrismaService) {}

  findById(id: string): Promise<WhatsAppNotificationWithOrder | null> {
    return this.prisma.whatsAppNotification.findUnique({
      where: { id },
      include: notificationOrderInclude,
    });
  }

  async findPaginated(params: {
    page: number;
    limit: number;
    status?: WhatsAppNotificationStatus;
    eventType?: WhatsAppEventType;
    orderId?: string;
    search?: string;
  }): Promise<{ items: WhatsAppNotificationWithOrder[]; total: number }> {
    const { page, limit, status, eventType, orderId, search } = params;
    const trimmedSearch = search?.trim();

    const where: Prisma.WhatsAppNotificationWhereInput = {
      ...(status ? { status } : {}),
      ...(eventType ? { eventType } : {}),
      ...(orderId ? { orderId } : {}),
      ...(trimmedSearch
        ? {
            OR: [
              {
                order: {
                  orderNumber: {
                    contains: trimmedSearch,
                    mode: 'insensitive' as const,
                  },
                },
              },
              ...(trimmedSearch.replace(/[^\d]/g, '').length >= 3
                ? [
                    {
                      phoneNumber: {
                        contains: trimmedSearch.replace(/[^\d]/g, ''),
                      },
                    },
                  ]
                : []),
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.whatsAppNotification.findMany({
        where,
        include: notificationOrderInclude,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.whatsAppNotification.count({ where }),
    ]);

    return { items, total };
  }

  findByOrderEventAndPhone(
    orderId: string,
    eventType: WhatsAppEventType,
    phoneNumber: string,
  ): Promise<WhatsAppNotification | null> {
    return this.prisma.whatsAppNotification.findUnique({
      where: {
        orderId_eventType_phoneNumber: { orderId, eventType, phoneNumber },
      },
    });
  }

  async createPending(
    data: CreateWhatsAppNotificationInput,
  ): Promise<WhatsAppNotification> {
    return this.prisma.whatsAppNotification.create({
      data: {
        phoneNumber: data.phoneNumber,
        eventType: data.eventType,
        templateName: data.templateName,
        status: WhatsAppNotificationStatus.PENDING,
        attempts: 1,
        order: { connect: { id: data.orderId } },
        ...(data.customerId
          ? { customer: { connect: { id: data.customerId } } }
          : {}),
      },
    });
  }

  markPendingRetry(id: string): Promise<WhatsAppNotification> {
    return this.prisma.whatsAppNotification.update({
      where: { id },
      data: {
        status: WhatsAppNotificationStatus.PENDING,
        attempts: { increment: 1 },
        errorMessage: null,
      },
    });
  }

  markSent(id: string, messageId?: string): Promise<WhatsAppNotification> {
    return this.prisma.whatsAppNotification.update({
      where: { id },
      data: {
        status: WhatsAppNotificationStatus.SENT,
        messageId: messageId ?? null,
        errorMessage: null,
        sentAt: new Date(),
      },
    });
  }

  markFailed(id: string, errorMessage: string): Promise<WhatsAppNotification> {
    return this.prisma.whatsAppNotification.update({
      where: { id },
      data: {
        status: WhatsAppNotificationStatus.FAILED,
        errorMessage,
      },
    });
  }

  findUserPhone(userId: string): Promise<{ phone: string | null } | null> {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: { phone: true },
    });
  }

  async findOrderPayload(
    orderId: string,
  ): Promise<OrderNotificationPayload | null> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
    });
    if (!order) {
      return null;
    }
    return toOrderNotificationPayload(order);
  }

  isUniqueConstraintError(error: unknown): boolean {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    );
  }
}
