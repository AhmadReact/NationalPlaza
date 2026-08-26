import { OrderStatus } from '../../../generated/prisma/client';

export const ORDER_CREATED_EVENT = 'order.created';
export const ORDER_STATUS_CHANGED_EVENT = 'order.status.changed';

export type OrderNotificationPayload = {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  total: string | number;
  shippingAmount: string | number;
  createdAt: Date;
  userId: string | null;
  guestPhone: string | null;
  shippingFullName: string;
  shippingPhone: string | null;
  billingPhone: string | null;
  deliveryMethodName: string;
  courier: string | null;
  trackingNumber: string | null;
  trackingUrl: string | null;
};

export class OrderCreatedEvent {
  constructor(public readonly order: OrderNotificationPayload) {}
}

export class OrderStatusChangedEvent {
  constructor(
    public readonly order: OrderNotificationPayload,
    public readonly oldStatus: OrderStatus,
    public readonly newStatus: OrderStatus,
  ) {}
}

export function toOrderNotificationPayload(order: {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  total: { toString(): string } | string | number;
  shippingAmount: { toString(): string } | string | number;
  createdAt: Date;
  userId: string | null;
  guestPhone: string | null;
  shippingFullName: string;
  shippingPhone: string | null;
  billingPhone: string | null;
  deliveryMethodName: string;
  courier?: string | null;
  trackingNumber?: string | null;
  trackingUrl?: string | null;
}): OrderNotificationPayload {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    total:
      typeof order.total === 'object' && order.total !== null
        ? order.total.toString()
        : order.total,
    shippingAmount:
      typeof order.shippingAmount === 'object' && order.shippingAmount !== null
        ? order.shippingAmount.toString()
        : order.shippingAmount,
    createdAt: order.createdAt,
    userId: order.userId,
    guestPhone: order.guestPhone,
    shippingFullName: order.shippingFullName,
    shippingPhone: order.shippingPhone,
    billingPhone: order.billingPhone,
    deliveryMethodName: order.deliveryMethodName,
    courier: order.courier ?? null,
    trackingNumber: order.trackingNumber ?? null,
    trackingUrl: order.trackingUrl ?? null,
  };
}
