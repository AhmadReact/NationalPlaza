import { BadRequestException, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { OrderStatus } from '../../generated/prisma/client';
import { InvoiceService } from './invoice.service';
import { OrdersService } from './orders.service';
import {
  OrderRepository,
  OrderWithItems,
} from './repositories/order.repository';

const ORDER_ID = '11111111-1111-1111-1111-111111111111';

function makeGuestOrder(
  overrides: Partial<OrderWithItems> = {},
): OrderWithItems {
  const now = new Date('2026-08-16T10:00:00.000Z');
  return {
    id: ORDER_ID,
    orderNumber: 'ORD-M5K2N1-A9X2',
    status: OrderStatus.PENDING,
    userId: null,
    guestEmail: 'guest@example.com',
    guestPhone: '+15551234567',
    subtotal: 100 as unknown as OrderWithItems['subtotal'],
    discountAmount: 0 as unknown as OrderWithItems['discountAmount'],
    shippingAmount: 10 as unknown as OrderWithItems['shippingAmount'],
    taxAmount: 0 as unknown as OrderWithItems['taxAmount'],
    taxRate: 0 as unknown as OrderWithItems['taxRate'],
    total: 110 as unknown as OrderWithItems['total'],
    couponId: null,
    couponCode: null,
    deliveryMethodId: null,
    deliveryMethodName: 'Standard Delivery',
    deliveryMethodPrice: 10 as unknown as OrderWithItems['deliveryMethodPrice'],
    billingSameAsShipping: true,
    shippingFullName: 'Jane Doe',
    shippingPhone: '+15551234567',
    shippingLine1: '123 Main St',
    shippingLine2: null,
    shippingCity: 'Lahore',
    shippingState: 'Punjab',
    shippingPostalCode: '54000',
    shippingCountry: 'Pakistan',
    billingFullName: 'Jane Doe',
    billingPhone: '+15551234567',
    billingLine1: '123 Main St',
    billingLine2: null,
    billingCity: 'Lahore',
    billingState: 'Punjab',
    billingPostalCode: '54000',
    billingCountry: 'Pakistan',
    notes: null,
    courier: null,
    trackingNumber: null,
    trackingUrl: null,
    createdAt: now,
    updatedAt: now,
    items: [
      {
        id: '33333333-3333-3333-3333-333333333333',
        orderId: ORDER_ID,
        productId: '44444444-4444-4444-4444-444444444444',
        productName: 'Samsung Galaxy S24',
        sku: 'SGS24',
        unitPrice:
          100 as unknown as OrderWithItems['items'][number]['unitPrice'],
        quantity: 1,
        lineTotal:
          100 as unknown as OrderWithItems['items'][number]['lineTotal'],
        createdAt: now,
      },
    ],
    ...overrides,
  };
}

describe('OrdersService guest lookup', () => {
  let service: OrdersService;
  let orderRepository: jest.Mocked<
    Pick<OrderRepository, 'findGuestById' | 'findGuestByOrderNumberAndEmail'>
  >;

  beforeEach(() => {
    orderRepository = {
      findGuestById: jest.fn(),
      findGuestByOrderNumberAndEmail: jest.fn(),
    };
    service = new OrdersService(
      orderRepository as unknown as OrderRepository,
      {} as InvoiceService,
      { emit: jest.fn() } as unknown as EventEmitter2,
    );
  });

  it('returns a guest order by id from the email View Order link', async () => {
    const order = makeGuestOrder();
    orderRepository.findGuestById.mockResolvedValue(order);

    const result = await service.findGuestOrder(ORDER_ID);

    expect(orderRepository.findGuestById).toHaveBeenCalledWith(ORDER_ID);
    expect(result.success).toBe(true);
    expect(result.data?.id).toBe(ORDER_ID);
    expect(result.data?.orderNumber).toBe('ORD-M5K2N1-A9X2');
    expect(result.data?.guestEmail).toBe('guest@example.com');
  });

  it('404s when the id is missing or belongs to a logged-in customer', async () => {
    orderRepository.findGuestById.mockResolvedValue(null);

    await expect(service.findGuestOrder(ORDER_ID)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('returns a guest order by order number and checkout email', async () => {
    const order = makeGuestOrder();
    orderRepository.findGuestByOrderNumberAndEmail.mockResolvedValue(order);

    const result = await service.lookupGuestOrder({
      orderNumber: 'ORD-M5K2N1-A9X2',
      email: 'guest@example.com',
    });

    expect(orderRepository.findGuestByOrderNumberAndEmail).toHaveBeenCalledWith(
      'ORD-M5K2N1-A9X2',
      'guest@example.com',
    );
    expect(result.data?.id).toBe(ORDER_ID);
  });

  it('404s when order number and email do not match a guest order', async () => {
    orderRepository.findGuestByOrderNumberAndEmail.mockResolvedValue(null);

    await expect(
      service.lookupGuestOrder({
        orderNumber: 'ORD-UNKNOWN',
        email: 'nobody@example.com',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('OrdersService status updates', () => {
  let service: OrdersService;
  let orderRepository: jest.Mocked<
    Pick<OrderRepository, 'findById' | 'updateStatus'>
  >;
  let eventEmitter: { emit: jest.Mock };

  beforeEach(() => {
    orderRepository = {
      findById: jest.fn(),
      updateStatus: jest.fn(),
    };
    eventEmitter = { emit: jest.fn() };
    service = new OrdersService(
      orderRepository as unknown as OrderRepository,
      {} as InvoiceService,
      eventEmitter as unknown as EventEmitter2,
    );
  });

  it('requires shippingAmount when confirming a pending order', async () => {
    orderRepository.findById.mockResolvedValue(
      makeGuestOrder({
        shippingAmount: 0 as unknown as OrderWithItems['shippingAmount'],
      }),
    );

    await expect(
      service.updateStatus(ORDER_ID, OrderStatus.CONFIRMED),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(orderRepository.updateStatus).not.toHaveBeenCalled();
  });

  it('confirms an already-quoted LCS order without sending shippingAmount', async () => {
    const pending = makeGuestOrder({
      shippingAmount: 533.6 as unknown as OrderWithItems['shippingAmount'],
      deliveryMethodPrice:
        533.6 as unknown as OrderWithItems['deliveryMethodPrice'],
      taxAmount: 80 as unknown as OrderWithItems['taxAmount'],
      total: 713.6 as unknown as OrderWithItems['total'],
      courier: 'Leopards',
    });
    const confirmed = {
      ...pending,
      status: OrderStatus.CONFIRMED,
    };
    orderRepository.findById.mockResolvedValue(pending);
    orderRepository.updateStatus.mockResolvedValue(confirmed);

    const result = await service.updateStatus(ORDER_ID, OrderStatus.CONFIRMED);

    expect(orderRepository.updateStatus).toHaveBeenCalledWith(
      ORDER_ID,
      OrderStatus.CONFIRMED,
      expect.objectContaining({
        amounts: undefined,
      }),
    );
    expect(result.data?.status).toBe(OrderStatus.CONFIRMED);
    expect(result.data?.shippingAmount).toBe(533.6);
    expect(result.data?.shippingPending).toBe(false);
    expect(eventEmitter.emit).toHaveBeenCalled();
  });

  it('confirms an order, stores shipping, and recalculates total', async () => {
    const pending = makeGuestOrder({
      shippingAmount: 0 as unknown as OrderWithItems['shippingAmount'],
      deliveryMethodPrice:
        0 as unknown as OrderWithItems['deliveryMethodPrice'],
      taxAmount: 80 as unknown as OrderWithItems['taxAmount'],
      total: 180 as unknown as OrderWithItems['total'],
    });
    const confirmed = {
      ...pending,
      status: OrderStatus.CONFIRMED,
      shippingAmount: 250 as unknown as OrderWithItems['shippingAmount'],
      deliveryMethodPrice:
        250 as unknown as OrderWithItems['deliveryMethodPrice'],
      total: 430 as unknown as OrderWithItems['total'],
    };
    orderRepository.findById.mockResolvedValue(pending);
    orderRepository.updateStatus.mockResolvedValue(confirmed);

    const result = await service.updateStatus(ORDER_ID, OrderStatus.CONFIRMED, {
      shippingAmount: 250,
    });

    expect(orderRepository.updateStatus).toHaveBeenCalledWith(
      ORDER_ID,
      OrderStatus.CONFIRMED,
      expect.objectContaining({
        amounts: { shippingAmount: 250, total: 430 },
      }),
    );
    expect(result.data?.status).toBe(OrderStatus.CONFIRMED);
    expect(result.data?.shippingAmount).toBe(250);
    expect(result.data?.total).toBe(430);
    expect(result.data?.shippingPending).toBe(false);
    expect(eventEmitter.emit).toHaveBeenCalled();
  });
});
