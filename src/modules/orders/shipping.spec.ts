import { OrderStatus } from '../../generated/prisma/client';
import { isShippingPending } from './shipping';

describe('isShippingPending', () => {
  it('is true for pending A TO Z orders with no shipping quote', () => {
    expect(isShippingPending(OrderStatus.PENDING, 0)).toBe(true);
  });

  it('is false once LCS quoted at checkout', () => {
    expect(isShippingPending(OrderStatus.PENDING, 533.6)).toBe(false);
  });

  it('is false after confirm', () => {
    expect(isShippingPending(OrderStatus.CONFIRMED, 0)).toBe(false);
  });
});
