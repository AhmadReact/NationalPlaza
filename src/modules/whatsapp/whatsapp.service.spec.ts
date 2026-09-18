import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  OrderStatus,
  WhatsAppEventType,
  WhatsAppNotificationStatus,
} from '../../generated/prisma/client';
import { OrderNotificationPayload } from '../orders/events/order.events';
import { WhatsAppAdminRecipientRepository } from './repositories/whatsapp-admin-recipient.repository';
import { WhatsAppNotificationRepository } from './repositories/whatsapp-notification.repository';
import { WhatsAppMetaClient } from './whatsapp-meta.client';
import { WhatsAppService } from './whatsapp.service';

const ACCESS_TOKEN = 'EAAG-super-secret-access-token';

function makeOrder(
  overrides: Partial<OrderNotificationPayload> = {},
): OrderNotificationPayload {
  return {
    id: '11111111-1111-1111-1111-111111111111',
    orderNumber: 'ORD-ABC123',
    status: OrderStatus.PENDING,
    total: '15000',
    shippingAmount: '0',
    createdAt: new Date('2026-08-14T10:00:00.000Z'),
    userId: '22222222-2222-2222-2222-222222222222',
    guestPhone: null,
    shippingFullName: 'Ali Khan',
    shippingPhone: '03001234567',
    billingPhone: null,
    deliveryMethodName: 'Leopards',
    courier: null,
    trackingNumber: null,
    trackingUrl: null,
    ...overrides,
  };
}

describe('WhatsAppService', () => {
  let service: WhatsAppService;
  let repository: jest.Mocked<WhatsAppNotificationRepository>;
  let recipientRepository: jest.Mocked<WhatsAppAdminRecipientRepository>;
  let metaClient: jest.Mocked<WhatsAppMetaClient>;
  let logs: string[];

  const config: Record<string, string> = {
    'whatsapp.accessToken': ACCESS_TOKEN,
    'whatsapp.phoneNumberId': '1234567890',
    'whatsapp.businessAccountId': 'waba-1',
    'whatsapp.templateLanguage': 'en_US',
    'whatsapp.templates.orderPlaced': 'order_placed',
    'whatsapp.templates.orderConfirmed': 'order_confirmed',
    'whatsapp.templates.shipment': 'order_shipped',
    'whatsapp.templates.delivered': 'order_delivered',
    'whatsapp.templates.cancelled': 'order_cancelled_v2',
    'whatsapp.templates.returned': 'order_returned',
    'whatsapp.templates.checkoutOtp': 'checkout_otp',
    'whatsapp.templates.adminNewOrder': 'admin_new_order',
    'whatsapp.testTemplate': 'hello_world',
  };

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
      findByOrderEventAndPhone: jest.fn().mockResolvedValue(null),
      createPending: jest.fn().mockImplementation((data) => ({
        id: 'notif-1',
        orderId: data.orderId,
        eventType: data.eventType,
        templateName: data.templateName,
        status: WhatsAppNotificationStatus.PENDING,
        attempts: 1,
      })),
      markPendingRetry: jest.fn(),
      markSent: jest.fn(),
      markFailed: jest.fn(),
      findUserPhone: jest.fn(),
      findOrderPayload: jest.fn(),
      findPaginated: jest.fn(),
      isUniqueConstraintError: jest.fn().mockReturnValue(false),
    } as unknown as jest.Mocked<WhatsAppNotificationRepository>;

    recipientRepository = {
      list: jest.fn().mockResolvedValue([]),
      listActivePhones: jest
        .fn()
        .mockResolvedValue(['923009876543', '923001111111']),
      findById: jest.fn(),
      findByPhone: jest.fn().mockResolvedValue(null),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      isUniqueConstraintError: jest.fn().mockReturnValue(false),
    } as unknown as jest.Mocked<WhatsAppAdminRecipientRepository>;

    metaClient = {
      buildTextMessage: jest.fn().mockImplementation((to, body) => ({
        messaging_product: 'whatsapp',
        to,
        type: 'text',
        text: { body },
      })),
      buildTemplateMessage: jest
        .fn()
        .mockImplementation((to, name, language, parameters) => ({
          messaging_product: 'whatsapp',
          to,
          type: 'template',
          template: {
            name,
            language: { code: language },
            components: [
              {
                type: 'body',
                parameters: parameters.map((text: string) => ({
                  type: 'text',
                  text,
                })),
              },
            ],
          },
        })),
      buildAuthenticationOtpMessage: jest
        .fn()
        .mockImplementation((to, name, language, otp) => ({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to,
          type: 'template',
          template: {
            name,
            language: { code: language },
            components: [
              {
                type: 'body',
                parameters: [{ type: 'text', text: otp }],
              },
              {
                type: 'button',
                sub_type: 'url',
                index: '0',
                parameters: [{ type: 'text', text: otp }],
              },
            ],
          },
        })),
      sendMessage: jest.fn().mockResolvedValue({
        success: true,
        messageId: 'wamid.test-1',
        retryable: false,
      }),
    } as unknown as jest.Mocked<WhatsAppMetaClient>;

    service = new WhatsAppService(
      { get: (key: string) => config[key] } as unknown as ConfigService,
      repository,
      recipientRepository,
      metaClient,
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('reports configuration without exposing the access token', () => {
    const health = service.getHealth();
    expect(health).toEqual({
      configured: true,
      phoneNumberIdConfigured: true,
      businessAccountIdConfigured: true,
      webhookVerifyTokenConfigured: false,
    });
    expect(JSON.stringify(health)).not.toContain(ACCESS_TOKEN);
  });

  it('sends an order confirmation template after a successful order', async () => {
    await service.sendOrderConfirmation(makeOrder());

    expect(repository.createPending).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: WhatsAppEventType.ORDER_CONFIRMATION,
        phoneNumber: '923001234567',
        templateName: 'order_placed',
      }),
    );
    expect(metaClient.buildTemplateMessage).toHaveBeenCalledWith(
      '923001234567',
      'order_placed',
      'en_US',
      ['Ali Khan', 'ORD-ABC123'],
      '11111111-1111-1111-1111-111111111111',
    );
    expect(repository.markSent).toHaveBeenCalledWith('notif-1', 'wamid.test-1');
  });

  it('sends an admin new-order template to each configured staff phone', async () => {
    await service.sendAdminNewOrderAlerts(makeOrder());

    expect(repository.createPending).toHaveBeenCalledTimes(2);
    expect(repository.createPending).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: WhatsAppEventType.ADMIN_NEW_ORDER,
        phoneNumber: '923009876543',
        templateName: 'admin_new_order',
        customerId: null,
      }),
    );
    expect(repository.createPending).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: WhatsAppEventType.ADMIN_NEW_ORDER,
        phoneNumber: '923001111111',
        templateName: 'admin_new_order',
        customerId: null,
      }),
    );
    expect(metaClient.buildTemplateMessage).toHaveBeenNthCalledWith(
      1,
      '923009876543',
      'admin_new_order',
      'en_US',
      ['ORD-ABC123', 'Ali Khan', '15,000', 'Leopards'],
      undefined,
    );
    expect(metaClient.buildTemplateMessage).toHaveBeenNthCalledWith(
      2,
      '923001111111',
      'admin_new_order',
      'en_US',
      ['ORD-ABC123', 'Ali Khan', '15,000', 'Leopards'],
      undefined,
    );
    expect(metaClient.buildTemplateMessage).not.toHaveBeenCalledWith(
      '923001234567',
      expect.anything(),
      expect.anything(),
      expect.anything(),
      expect.anything(),
    );
  });

  it('skips admin alerts when no active staff recipients exist', async () => {
    recipientRepository.listActivePhones.mockResolvedValue([]);

    await service.sendAdminNewOrderAlerts(makeOrder());

    expect(repository.createPending).not.toHaveBeenCalled();
    expect(metaClient.sendMessage).not.toHaveBeenCalled();
    expect(logs.join('\n')).toContain('no active admin recipients');
  });

  it('creates a staff WhatsApp recipient after normalizing the phone', async () => {
    const now = new Date('2026-09-17T08:00:00.000Z');
    recipientRepository.create.mockResolvedValue({
      id: 'rec-1',
      phoneNumber: '923001234567',
      label: 'Night shift',
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });

    const result = await service.createAdminRecipient({
      phoneNumber: '03001234567',
      label: 'Night shift',
    });

    expect(recipientRepository.create).toHaveBeenCalledWith({
      phoneNumber: '923001234567',
      label: 'Night shift',
      isActive: undefined,
    });
    expect(result.data).toEqual(
      expect.objectContaining({
        id: 'rec-1',
        phoneNumber: '923001234567',
        label: 'Night shift',
        isActive: true,
      }),
    );
  });

  it('sends a checkout authentication OTP without logging the code', async () => {
    await service.sendAuthenticationOtp('03001234567', '482913');

    expect(metaClient.buildAuthenticationOtpMessage).toHaveBeenCalledWith(
      '923001234567',
      'checkout_otp',
      'en_US',
      '482913',
    );
    expect(metaClient.sendMessage).toHaveBeenCalled();
    expect(logs.join('\n')).toContain('Checkout OTP accepted');
    expect(logs.join('\n')).not.toContain('482913');
  });

  it('sends shipped, delivered, and cancelled templates for matching statuses', async () => {
    await service.sendOrderStatusUpdate(
      makeOrder({
        status: OrderStatus.SHIPPED,
        courier: 'Leopards',
        trackingNumber: '123456789',
        trackingUrl: 'https://track.example.com/123456789',
      }),
      OrderStatus.CONFIRMED,
      OrderStatus.SHIPPED,
    );
    expect(metaClient.buildTemplateMessage).toHaveBeenCalledWith(
      '923001234567',
      'order_shipped',
      'en_US',
      [
        'Ali Khan',
        'ORD-ABC123',
        'Leopards',
        '123456789 | https://track.example.com/123456789',
      ],
      '11111111-1111-1111-1111-111111111111',
    );

    await service.sendOrderStatusUpdate(
      makeOrder({ status: OrderStatus.DELIVERED }),
      OrderStatus.SHIPPED,
      OrderStatus.DELIVERED,
    );
    expect(metaClient.buildTemplateMessage).toHaveBeenCalledWith(
      '923001234567',
      'order_delivered',
      'en_US',
      ['Ali Khan', 'ORD-ABC123'],
      '11111111-1111-1111-1111-111111111111',
    );

    await service.sendOrderStatusUpdate(
      makeOrder({ status: OrderStatus.CANCELLED }),
      OrderStatus.PENDING,
      OrderStatus.CANCELLED,
    );
    expect(metaClient.buildTemplateMessage).toHaveBeenCalledWith(
      '923001234567',
      'order_cancelled_v2',
      'en_US',
      ['Ali Khan', 'ORD-ABC123'],
      '11111111-1111-1111-1111-111111111111',
    );
  });

  it('sends confirmed and returned templates with customer-facing copy vars', async () => {
    await service.sendOrderStatusUpdate(
      makeOrder({
        status: OrderStatus.CONFIRMED,
        shippingAmount: '250',
        total: '15250',
      }),
      OrderStatus.PENDING,
      OrderStatus.CONFIRMED,
    );
    expect(metaClient.buildTemplateMessage).toHaveBeenCalledWith(
      '923001234567',
      'order_confirmed',
      'en_US',
      ['Ali Khan', 'ORD-ABC123', '250', '15,250'],
      '11111111-1111-1111-1111-111111111111',
    );

    await service.sendOrderStatusUpdate(
      makeOrder({ status: OrderStatus.RETURNED }),
      OrderStatus.DELIVERED,
      OrderStatus.RETURNED,
    );
    expect(metaClient.buildTemplateMessage).toHaveBeenCalledWith(
      '923001234567',
      'order_returned',
      'en_US',
      ['Ali Khan', 'ORD-ABC123'],
      '11111111-1111-1111-1111-111111111111',
    );
  });

  it('does not send a cancellation when the status did not change', async () => {
    await service.handleStatusChanged({
      order: makeOrder({ status: OrderStatus.CANCELLED }),
      oldStatus: OrderStatus.CANCELLED,
      newStatus: OrderStatus.CANCELLED,
    });

    expect(repository.createPending).not.toHaveBeenCalled();
    expect(metaClient.sendMessage).not.toHaveBeenCalled();
  });

  it('prevents duplicate notifications when one was already sent', async () => {
    repository.findByOrderEventAndPhone.mockResolvedValue({
      id: 'notif-1',
      status: WhatsAppNotificationStatus.SENT,
      eventType: WhatsAppEventType.ORDER_CONFIRMATION,
      orderId: makeOrder().id,
      attempts: 1,
      updatedAt: new Date(),
    } as never);

    await service.sendOrderConfirmation(makeOrder());

    expect(metaClient.sendMessage).not.toHaveBeenCalled();
    expect(repository.createPending).not.toHaveBeenCalled();
    expect(repository.markSent).not.toHaveBeenCalled();
  });

  it('logs a Meta failure and marks the notification FAILED', async () => {
    metaClient.sendMessage.mockResolvedValue({
      success: false,
      retryable: false,
      statusCode: 400,
      error: 'Template not found',
    });

    await service.sendOrderConfirmation(makeOrder());

    expect(repository.markFailed).toHaveBeenCalledWith(
      'notif-1',
      'Template not found',
    );
    expect(repository.markSent).not.toHaveBeenCalled();
  });

  it('never writes the access token into logs', async () => {
    metaClient.sendMessage.mockResolvedValue({
      success: false,
      retryable: false,
      error: `Unauthorized Bearer ${ACCESS_TOKEN}`,
    });

    await service.sendOrderConfirmation(makeOrder());

    const joined = logs.join('\n');
    expect(joined).not.toContain(ACCESS_TOKEN);
    expect(joined).toContain('[REDACTED]');
  });

  it('lists notification history without exposing the access token', async () => {
    repository.findPaginated.mockResolvedValue({
      items: [
        {
          id: 'notif-1',
          orderId: makeOrder().id,
          customerId: makeOrder().userId,
          phoneNumber: '923001234567',
          eventType: WhatsAppEventType.ORDER_CONFIRMATION,
          templateName: 'order_placed',
          status: WhatsAppNotificationStatus.FAILED,
          messageId: null,
          errorMessage: 'Template not found',
          attempts: 1,
          sentAt: null,
          createdAt: new Date('2026-08-14T10:00:00.000Z'),
          updatedAt: new Date('2026-08-14T10:00:00.000Z'),
          order: { orderNumber: 'ORD-ABC123' },
        },
      ],
      total: 1,
    });

    const result = await service.listNotifications({ page: 1, limit: 20 });

    expect(repository.findPaginated).toHaveBeenCalledWith({
      page: 1,
      limit: 20,
      status: undefined,
      eventType: undefined,
      orderId: undefined,
      search: undefined,
    });
    expect(result.data).toEqual([
      expect.objectContaining({
        id: 'notif-1',
        orderNumber: 'ORD-ABC123',
        eventType: WhatsAppEventType.ORDER_CONFIRMATION,
        status: WhatsAppNotificationStatus.FAILED,
        phoneNumber: '923001234567',
      }),
    ]);
    expect(JSON.stringify(result)).not.toContain(ACCESS_TOKEN);
  });

  it('sends hello_world template for the default admin test', async () => {
    const result = await service.sendTestMessage({
      phoneNumber: '03001234567',
    });

    expect(metaClient.buildTemplateMessage).toHaveBeenCalledWith(
      '923001234567',
      'hello_world',
      'en_US',
      [],
    );
    expect(result.data).toEqual(
      expect.objectContaining({
        to: '923001234567',
        type: 'template',
        templateName: 'hello_world',
        status: 'ACCEPTED',
        messageId: 'wamid.test-1',
      }),
    );
  });
});
