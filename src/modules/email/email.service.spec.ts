import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  EmailNotificationStatus,
  EmailNotificationType,
  OrderStatus,
} from '../../generated/prisma/client';
import { OrderNotificationPayload } from '../orders/events/order.events';
import { EmailService } from './email.service';
import { OrderEmailContext, ResendClient } from './email.types';
import {
  CreateEmailNotificationInput,
  EmailNotificationRepository,
} from './repositories/email-notification.repository';

const API_KEY = 're_test_secret_api_key_do_not_log';

function makeOrder(
  overrides: Partial<OrderNotificationPayload> = {},
): OrderNotificationPayload {
  return {
    id: '11111111-1111-1111-1111-111111111111',
    orderNumber: 'NE-10025',
    status: OrderStatus.PENDING,
    total: '150300',
    shippingAmount: '0',
    createdAt: new Date('2026-08-14T10:00:00.000Z'),
    userId: '22222222-2222-2222-2222-222222222222',
    guestPhone: null,
    shippingFullName: 'Ahmad',
    shippingPhone: '03001234567',
    billingPhone: null,
    deliveryMethodName: 'Standard Delivery',
    courier: null,
    trackingNumber: null,
    trackingUrl: null,
    ...overrides,
  };
}

function makeContext(
  overrides: Partial<OrderEmailContext> = {},
): OrderEmailContext {
  const order = makeOrder();
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    createdAt: order.createdAt,
    updatedAt: new Date('2026-08-14T12:00:00.000Z'),
    userId: order.userId,
    customerName: 'Ahmad',
    customerEmail: 'ahmad@example.com',
    items: [
      {
        productName: 'Samsung Galaxy S24',
        quantity: 1,
        unitPrice: '150000',
        lineTotal: '150000',
      },
    ],
    subtotal: '150000',
    shippingAmount: '300',
    discountAmount: '0',
    taxAmount: '0',
    total: '150300',
    shippingAddress: {
      name: 'Ahmad',
      line1: '123 Test Street',
      line2: null,
      city: 'Lahore',
      province: 'Punjab',
      postalCode: '54000',
      country: 'Pakistan',
      phone: '03001234567',
    },
    paymentMethod: 'Not specified',
    deliveryMethodName: 'Standard Delivery',
    courier: 'Leopards',
    trackingNumber: 'TRK-99',
    trackingUrl: 'https://track.example.com/TRK-99',
    notes: 'Customer requested cancellation',
    cancellationReason: 'Customer requested cancellation',
    ...overrides,
  };
}

describe('EmailService', () => {
  let service: EmailService;
  let repository: jest.Mocked<EmailNotificationRepository>;
  let resend: { emails: { send: jest.Mock } };
  let logs: string[];
  const config: Record<string, unknown> = {
    nodeEnv: 'test',
    'email.resendApiKey': API_KEY,
    'email.from': 'National Electronics <orders@nationalshop.com>',
    'email.replyTo': 'support@nationalshop.com',
    'email.frontendUrl': 'https://nationalshop.com',
    'email.brand': {
      name: 'National Electronics',
      country: 'Pakistan',
      supportPhone: '+92 XXX XXXXXXX',
      primaryColor: '#1B365D',
      accentColor: '#0F766E',
      backgroundColor: '#F4F6F8',
      surfaceColor: '#FFFFFF',
      textColor: '#1F2937',
      mutedColor: '#6B7280',
      borderColor: '#E5E7EB',
    },
  };

  function createService(
    configOverrides: Record<string, unknown> = {},
    client: ResendClient | null = resend,
  ) {
    return new EmailService(
      {
        get: (key: string) =>
          Object.prototype.hasOwnProperty.call(configOverrides, key)
            ? configOverrides[key]
            : config[key],
      } as unknown as ConfigService,
      repository,
      client,
    );
  }

  beforeEach(() => {
    logs = [];
    jest.spyOn(Logger.prototype, 'log').mockImplementation((message) => {
      logs.push(String(message));
    });
    jest.spyOn(Logger.prototype, 'warn').mockImplementation((message) => {
      logs.push(String(message));
    });
    jest.spyOn(Logger.prototype, 'error').mockImplementation((message) => {
      logs.push(String(message));
    });

    repository = {
      findById: jest.fn(),
      findByIdempotencyKey: jest.fn().mockResolvedValue(null),
      createPending: jest
        .fn()
        .mockImplementation((data: CreateEmailNotificationInput) => ({
          id: 'email-1',
          idempotencyKey: data.idempotencyKey,
          orderId: data.orderId ?? null,
          type: data.type,
          recipient: data.recipient,
          subject: data.subject,
          status: EmailNotificationStatus.PENDING,
          attempts: 1,
        })),
      markPendingRetry: jest.fn(),
      markSent: jest.fn(),
      markFailed: jest.fn(),
      findOrderEmailContext: jest.fn().mockResolvedValue(makeContext()),
      findPaginated: jest.fn(),
      isUniqueConstraintError: jest.fn().mockReturnValue(false),
    } as unknown as jest.Mocked<EmailNotificationRepository>;

    resend = {
      emails: {
        send: jest.fn().mockResolvedValue({
          data: { id: 're_msg_1' },
          error: null,
        }),
      },
    };

    service = createService();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('initializes without exposing the API key in health', () => {
    const health = service.getHealth();
    expect(health).toEqual({
      configured: true,
      fromConfigured: true,
      replyToConfigured: true,
      frontendUrlConfigured: true,
    });
    expect(JSON.stringify(health)).not.toContain(API_KEY);
  });

  it('throws in production when RESEND_API_KEY is missing', () => {
    expect(() =>
      createService({ nodeEnv: 'production', 'email.resendApiKey': '' }, null),
    ).toThrow(/RESEND_API_KEY is required in production/);
  });

  it('does not throw in development when the API key is missing', () => {
    expect(() =>
      createService({ nodeEnv: 'development', 'email.resendApiKey': '' }, null),
    ).not.toThrow();
  });

  it('sends an order confirmation to the customer with the correct subject and data', async () => {
    await service.sendOrderConfirmation(makeOrder());

    expect(resend.emails.send).toHaveBeenCalledTimes(1);
    const [payload, options] = resend.emails.send.mock.calls[0] as [
      {
        to: string;
        subject: string;
        html: string;
        text: string;
        from: string;
      },
      { idempotencyKey: string },
    ];

    expect(payload.to).toBe('ahmad@example.com');
    expect(payload.from).toContain('orders@nationalshop.com');
    expect(payload.subject).toBe(
      'Order Placed - National Electronics - #NE-10025',
    );
    expect(payload.html).toContain('Samsung Galaxy S24');
    expect(payload.html).toContain('NE-10025');
    expect(payload.html).toContain(
      'https://nationalshop.com/orders/11111111-1111-1111-1111-111111111111',
    );
    expect(payload.text).toContain(
      'Your order has been placed and we will confirm your order',
    );
    expect(options.idempotencyKey).toBe(
      'order-confirmation-11111111-1111-1111-1111-111111111111',
    );
    expect(repository.markSent.mock.calls).toEqual([['email-1', 're_msg_1']]);
    expect(logs.join('\n')).toContain('ORDER_EMAIL_SENT');
    expect(logs.join('\n')).not.toContain(API_KEY);
  });

  it('records a failed send without throwing', async () => {
    resend.emails.send.mockResolvedValue({
      data: null,
      error: {
        message: `Unauthorized ${API_KEY}`,
        name: 'invalid_api_key',
        statusCode: 401,
      },
    });

    await expect(
      service.sendOrderConfirmation(makeOrder()),
    ).resolves.toBeUndefined();

    expect(repository.markFailed.mock.calls[0]?.[0]).toBe('email-1');
    expect(String(repository.markFailed.mock.calls[0]?.[1])).toContain(
      '[REDACTED]',
    );
    expect(repository.markSent.mock.calls).toEqual([]);
    expect(logs.join('\n')).toContain('ORDER_EMAIL_FAILED');
    expect(logs.join('\n')).not.toContain(API_KEY);
  });

  it('sends a status email for confirmed orders', async () => {
    repository.findOrderEmailContext.mockResolvedValue(
      makeContext({ status: OrderStatus.CONFIRMED }),
    );

    await service.sendOrderStatusUpdate(
      makeOrder({ status: OrderStatus.CONFIRMED }),
      OrderStatus.PENDING,
      OrderStatus.CONFIRMED,
    );

    const [payload, options] = resend.emails.send.mock.calls[0] as [
      { to: string; subject: string; html: string },
      { idempotencyKey: string },
    ];
    expect(payload.to).toBe('ahmad@example.com');
    expect(payload.subject).toContain('NE-10025');
    expect(payload.subject).toContain('Confirmed');
    expect(payload.html).toContain('Confirmed');
    expect(options.idempotencyKey).toBe(
      'order-status-11111111-1111-1111-1111-111111111111-CONFIRMED',
    );
  });

  it('sends a shipped email with courier and tracking', async () => {
    repository.findOrderEmailContext.mockResolvedValue(
      makeContext({ status: OrderStatus.SHIPPED }),
    );

    await service.sendOrderShipped(
      makeOrder({
        status: OrderStatus.SHIPPED,
        courier: 'Leopards',
        trackingNumber: 'TRK-99',
        trackingUrl: 'https://track.example.com/TRK-99',
      }),
    );

    const [payload, options] = resend.emails.send.mock.calls[0] as [
      { subject: string; html: string; text: string },
      { idempotencyKey: string },
    ];
    expect(payload.subject).toBe(
      'Order Shipped - National Electronics - #NE-10025',
    );
    expect(payload.html).toContain('Leopards');
    expect(payload.html).toContain('TRK-99');
    expect(payload.html).toContain('https://track.example.com/TRK-99');
    expect(payload.text).toContain('Tracking number: TRK-99');
    expect(options.idempotencyKey).toBe(
      'order-shipped-11111111-1111-1111-1111-111111111111',
    );
  });

  it('sends a delivered email', async () => {
    repository.findOrderEmailContext.mockResolvedValue(
      makeContext({ status: OrderStatus.DELIVERED }),
    );

    await service.sendOrderDelivered(
      makeOrder({ status: OrderStatus.DELIVERED }),
    );

    const [payload] = resend.emails.send.mock.calls[0] as [
      { subject: string; html: string },
    ];
    expect(payload.subject).toBe(
      'Order Delivered - National Electronics - #NE-10025',
    );
    expect(payload.html).toContain('has been delivered');
  });

  it('sends a cancelled email with the cancellation reason', async () => {
    repository.findOrderEmailContext.mockResolvedValue(
      makeContext({ status: OrderStatus.CANCELLED }),
    );

    await service.sendOrderCancelled(
      makeOrder({ status: OrderStatus.CANCELLED }),
    );

    const [payload] = resend.emails.send.mock.calls[0] as [
      { subject: string; html: string; text: string },
    ];
    expect(payload.subject).toBe(
      'Order Cancelled - National Electronics - #NE-10025',
    );
    expect(payload.html).toContain('Customer requested cancellation');
    expect(payload.text).toContain('Reason: Customer requested cancellation');
  });

  it('prevents duplicate order confirmation emails', async () => {
    repository.findByIdempotencyKey.mockResolvedValue({
      id: 'email-1',
      status: EmailNotificationStatus.SENT,
      type: EmailNotificationType.ORDER_CONFIRMATION,
      orderId: makeOrder().id,
      recipient: 'ahmad@example.com',
      idempotencyKey: 'order-confirmation-11111111-1111-1111-1111-111111111111',
      attempts: 1,
      updatedAt: new Date(),
    } as never);

    await service.sendOrderConfirmation(makeOrder());

    expect(resend.emails.send.mock.calls).toEqual([]);
    expect(repository.createPending.mock.calls).toEqual([]);
    expect(repository.markSent.mock.calls).toEqual([]);
    expect(logs.join('\n')).toContain('ORDER_EMAIL_SKIPPED_DUPLICATE');
  });

  it('uses the same idempotency key when retrying a failed confirmation', async () => {
    repository.findByIdempotencyKey.mockResolvedValue({
      id: 'email-1',
      status: EmailNotificationStatus.FAILED,
      type: EmailNotificationType.ORDER_CONFIRMATION,
      orderId: makeOrder().id,
      recipient: 'ahmad@example.com',
      idempotencyKey: 'order-confirmation-11111111-1111-1111-1111-111111111111',
      attempts: 1,
      updatedAt: new Date(),
    } as never);
    repository.markPendingRetry.mockResolvedValue({
      id: 'email-1',
      status: EmailNotificationStatus.PENDING,
    } as never);

    await service.sendOrderConfirmation(makeOrder(), true);

    const sendCalls = resend.emails.send.mock.calls as Array<
      [unknown, { idempotencyKey: string }]
    >;
    expect(sendCalls[0][1].idempotencyKey).toBe(
      'order-confirmation-11111111-1111-1111-1111-111111111111',
    );
  });

  it('skips sending when Resend is not configured instead of throwing', async () => {
    const unconfigured = createService(
      { nodeEnv: 'development', 'email.resendApiKey': '' },
      null,
    );

    await expect(
      unconfigured.sendOrderConfirmation(makeOrder()),
    ).resolves.toBeUndefined();
    expect(resend.emails.send.mock.calls).toEqual([]);
  });

  it('does not call Resend when the order has no valid recipient', async () => {
    repository.findOrderEmailContext.mockResolvedValue(
      makeContext({ customerEmail: null }),
    );

    await service.sendOrderConfirmation(makeOrder());

    expect(resend.emails.send.mock.calls).toEqual([]);
    expect(repository.createPending.mock.calls).toEqual([]);
  });
});
