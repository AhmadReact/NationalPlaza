import { OrderStatus } from '../../generated/prisma/client';

/**
 * Allowed status transitions for the order lifecycle.
 *
 * PENDING → CONFIRMED | CANCELLED
 * CONFIRMED → SHIPPED | CANCELLED
 * SHIPPED → DELIVERED | RETURNED
 * DELIVERED → RETURNED
 * CANCELLED / RETURNED → terminal
 */
export const ORDER_STATUS_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  [OrderStatus.PENDING]: [OrderStatus.CONFIRMED, OrderStatus.CANCELLED],
  [OrderStatus.CONFIRMED]: [OrderStatus.SHIPPED, OrderStatus.CANCELLED],
  [OrderStatus.SHIPPED]: [OrderStatus.DELIVERED, OrderStatus.RETURNED],
  [OrderStatus.DELIVERED]: [OrderStatus.RETURNED],
  [OrderStatus.CANCELLED]: [],
  [OrderStatus.RETURNED]: [],
};

export function canTransitionOrderStatus(
  from: OrderStatus,
  to: OrderStatus,
): boolean {
  if (from === to) {
    return true;
  }
  return ORDER_STATUS_TRANSITIONS[from]?.includes(to) ?? false;
}

/** Statuses that should restore product stock when entered. */
export const STOCK_RESTORE_STATUSES: OrderStatus[] = [
  OrderStatus.CANCELLED,
  OrderStatus.RETURNED,
];

/** Statuses from which cancelling/returning restores stock (items were deducted). */
export const STOCK_ALREADY_DEDUCTED_STATUSES: OrderStatus[] = [
  OrderStatus.PENDING,
  OrderStatus.CONFIRMED,
  OrderStatus.SHIPPED,
  OrderStatus.DELIVERED,
];
