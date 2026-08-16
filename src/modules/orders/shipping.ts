import { OrderStatus } from '../../generated/prisma/client';

export const SHIPPING_PENDING_MESSAGE =
  'Our representative will tell you the shipping charges.';

export function isShippingPending(status: OrderStatus): boolean {
  return status === OrderStatus.PENDING;
}

export function recalculateOrderTotal(params: {
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  shippingAmount: number;
}): number {
  const taxable = Math.max(params.subtotal - params.discountAmount, 0);
  return Number(
    (taxable + params.shippingAmount + params.taxAmount).toFixed(2),
  );
}
