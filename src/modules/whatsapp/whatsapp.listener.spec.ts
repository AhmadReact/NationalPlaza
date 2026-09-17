import { Logger } from '@nestjs/common';
import { OrderStatus } from '../../generated/prisma/client';
import {
  OrderCreatedEvent,
  OrderNotificationPayload,
} from '../orders/events/order.events';
import { WhatsAppOrderListener } from './whatsapp.listener';
import { WhatsAppService } from './whatsapp.service';

function makeOrder(): OrderNotificationPayload {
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
  };
}

describe('WhatsAppOrderListener', () => {
  let listener: WhatsAppOrderListener;
  let whatsAppService: jest.Mocked<
    Pick<WhatsAppService, 'sendOrderConfirmation' | 'sendAdminNewOrderAlerts'>
  >;

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    whatsAppService = {
      sendOrderConfirmation: jest.fn().mockResolvedValue(undefined),
      sendAdminNewOrderAlerts: jest.fn().mockResolvedValue(undefined),
    };
    listener = new WhatsAppOrderListener(
      whatsAppService as unknown as WhatsAppService,
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('sends customer confirmation and admin alerts on order.created', async () => {
    const event = new OrderCreatedEvent(makeOrder());

    await listener.handleOrderCreated(event);

    expect(whatsAppService.sendOrderConfirmation).toHaveBeenCalledWith(
      event.order,
    );
    expect(whatsAppService.sendAdminNewOrderAlerts).toHaveBeenCalledWith(
      event.order,
    );
  });

  it('still notifies admins if customer WhatsApp dispatch throws', async () => {
    whatsAppService.sendOrderConfirmation.mockRejectedValue(
      new Error('customer send failed'),
    );
    const event = new OrderCreatedEvent(makeOrder());

    await listener.handleOrderCreated(event);

    expect(whatsAppService.sendAdminNewOrderAlerts).toHaveBeenCalledWith(
      event.order,
    );
  });
});
