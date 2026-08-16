import { OrderStatus } from '../../generated/prisma/client';
import {
  canTransitionOrderStatus,
  ORDER_STATUS_TRANSITIONS,
} from './order-status';
import { recalculateOrderTotal } from './shipping';

describe('order status transitions', () => {
  it('allows PENDING → CONFIRMED → SHIPPED → DELIVERED', () => {
    expect(ORDER_STATUS_TRANSITIONS[OrderStatus.PENDING]).toEqual([
      OrderStatus.CONFIRMED,
      OrderStatus.CANCELLED,
    ]);
    expect(
      canTransitionOrderStatus(OrderStatus.PENDING, OrderStatus.CONFIRMED),
    ).toBe(true);
    expect(
      canTransitionOrderStatus(OrderStatus.CONFIRMED, OrderStatus.SHIPPED),
    ).toBe(true);
    expect(
      canTransitionOrderStatus(OrderStatus.SHIPPED, OrderStatus.DELIVERED),
    ).toBe(true);
  });

  it('does not allow skipping confirmation', () => {
    expect(
      canTransitionOrderStatus(OrderStatus.PENDING, OrderStatus.SHIPPED),
    ).toBe(false);
  });
});

describe('recalculateOrderTotal', () => {
  it('adds shipping after discount and tax', () => {
    expect(
      recalculateOrderTotal({
        subtotal: 1000,
        discountAmount: 100,
        taxAmount: 72,
        shippingAmount: 250,
      }),
    ).toBe(1222);
  });
});
