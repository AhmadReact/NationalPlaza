import { Injectable } from '@nestjs/common';
import {
  EmailNotification,
  EmailNotificationStatus,
  EmailNotificationType,
  OrderStatus,
  Prisma,
} from '../../../generated/prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { OrderEmailContext } from '../email.types';

export type CreateEmailNotificationInput = {
  idempotencyKey: string;
  orderId?: string | null;
  customerId?: string | null;
  recipient: string;
  type: EmailNotificationType;
  subject: string;
};

const notificationOrderInclude = {
  order: {
    select: { orderNumber: true },
  },
} satisfies Prisma.EmailNotificationInclude;

export type EmailNotificationWithOrder = EmailNotification & {
  order: { orderNumber: string } | null;
};

@Injectable()
export class EmailNotificationRepository {
  constructor(private readonly prisma: PrismaService) {}

  findById(id: string): Promise<EmailNotificationWithOrder | null> {
    return this.prisma.emailNotification.findUnique({
      where: { id },
      include: notificationOrderInclude,
    });
  }

  findByIdempotencyKey(
    idempotencyKey: string,
  ): Promise<EmailNotification | null> {
    return this.prisma.emailNotification.findUnique({
      where: { idempotencyKey },
    });
  }

  async findPaginated(params: {
    page: number;
    limit: number;
    status?: EmailNotificationStatus;
    type?: EmailNotificationType;
    orderId?: string;
    search?: string;
  }): Promise<{ items: EmailNotificationWithOrder[]; total: number }> {
    const { page, limit, status, type, orderId, search } = params;
    const trimmedSearch = search?.trim();

    const where: Prisma.EmailNotificationWhereInput = {
      ...(status ? { status } : {}),
      ...(type ? { type } : {}),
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
              {
                recipient: {
                  contains: trimmedSearch,
                  mode: 'insensitive' as const,
                },
              },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.emailNotification.findMany({
        where,
        include: notificationOrderInclude,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.emailNotification.count({ where }),
    ]);

    return { items, total };
  }

  async createPending(
    data: CreateEmailNotificationInput,
  ): Promise<EmailNotification> {
    return this.prisma.emailNotification.create({
      data: {
        idempotencyKey: data.idempotencyKey,
        recipient: data.recipient,
        type: data.type,
        subject: data.subject,
        provider: 'resend',
        status: EmailNotificationStatus.PENDING,
        attempts: 1,
        ...(data.orderId ? { order: { connect: { id: data.orderId } } } : {}),
        ...(data.customerId
          ? { customer: { connect: { id: data.customerId } } }
          : {}),
      },
    });
  }

  markPendingRetry(id: string): Promise<EmailNotification> {
    return this.prisma.emailNotification.update({
      where: { id },
      data: {
        status: EmailNotificationStatus.PENDING,
        attempts: { increment: 1 },
        errorMessage: null,
      },
    });
  }

  markSent(id: string, providerMessageId?: string): Promise<EmailNotification> {
    return this.prisma.emailNotification.update({
      where: { id },
      data: {
        status: EmailNotificationStatus.SENT,
        providerMessageId: providerMessageId ?? null,
        errorMessage: null,
        sentAt: new Date(),
      },
    });
  }

  markFailed(id: string, errorMessage: string): Promise<EmailNotification> {
    return this.prisma.emailNotification.update({
      where: { id },
      data: {
        status: EmailNotificationStatus.FAILED,
        errorMessage,
      },
    });
  }

  async findOrderEmailContext(
    orderId: string,
  ): Promise<OrderEmailContext | null> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        items: { orderBy: { createdAt: 'asc' } },
        user: {
          select: {
            email: true,
            firstName: true,
            lastName: true,
          },
        },
      },
    });

    if (!order) {
      return null;
    }

    const customerName =
      order.shippingFullName?.trim() ||
      [order.user?.firstName, order.user?.lastName]
        .filter(Boolean)
        .join(' ')
        .trim() ||
      'Customer';

    const customerEmail = order.guestEmail?.trim() || order.user?.email || null;

    return {
      id: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
      userId: order.userId,
      customerName,
      customerEmail,
      items: order.items.map((item) => ({
        productName: item.productName,
        quantity: item.quantity,
        unitPrice: item.unitPrice.toString(),
        lineTotal: item.lineTotal.toString(),
      })),
      subtotal: order.subtotal.toString(),
      shippingAmount: order.shippingAmount.toString(),
      discountAmount: order.discountAmount.toString(),
      taxAmount: order.taxAmount.toString(),
      total: order.total.toString(),
      shippingAddress: {
        name: order.shippingFullName,
        line1: order.shippingLine1,
        line2: order.shippingLine2,
        city: order.shippingCity,
        province: order.shippingState,
        postalCode: order.shippingPostalCode,
        country: order.shippingCountry,
        phone: order.shippingPhone,
      },
      paymentMethod: 'Not specified',
      deliveryMethodName: order.deliveryMethodName,
      courier: order.courier,
      trackingNumber: order.trackingNumber,
      trackingUrl: order.trackingUrl,
      notes: order.notes,
      cancellationReason:
        order.status === OrderStatus.CANCELLED ? order.notes : null,
    };
  }

  isUniqueConstraintError(error: unknown): boolean {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    );
  }
}
