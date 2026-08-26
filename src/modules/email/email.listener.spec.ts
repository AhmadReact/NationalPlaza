import { Logger } from '@nestjs/common';
import { OrderStatus } from '../../generated/prisma/client';
import {
  OrderCreatedEvent,
  OrderStatusChangedEvent,
} from '../orders/events/order.events';
import { EmailOrderListener } from './email.listener';
import { EmailService } from './email.service';

describe('EmailOrderListener', () => {
  let listener: EmailOrderListener;
  let emailService: jest.Mocked<
    Pick<EmailService, 'sendOrderConfirmation' | 'handleStatusChanged'>
  >;

  const order = {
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
  };

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    emailService = {
      sendOrderConfirmation: jest.fn().mockResolvedValue(undefined),
      handleStatusChanged: jest.fn().mockResolvedValue(undefined),
    };
    listener = new EmailOrderListener(emailService as unknown as EmailService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('sends a confirmation after order.created', async () => {
    await listener.handleOrderCreated(new OrderCreatedEvent(order));
    expect(emailService.sendOrderConfirmation).toHaveBeenCalledWith(order);
  });

  it('does not throw when confirmation email fails', async () => {
    emailService.sendOrderConfirmation.mockRejectedValue(
      new Error('Resend unavailable'),
    );

    await expect(
      listener.handleOrderCreated(new OrderCreatedEvent(order)),
    ).resolves.toBeUndefined();
  });

  it('does not throw when status email fails', async () => {
    emailService.handleStatusChanged.mockRejectedValue(
      new Error('Resend unavailable'),
    );

    await expect(
      listener.handleOrderStatusChanged(
        new OrderStatusChangedEvent(
          { ...order, status: OrderStatus.CONFIRMED },
          OrderStatus.PENDING,
          OrderStatus.CONFIRMED,
        ),
      ),
    ).resolves.toBeUndefined();
  });
});
