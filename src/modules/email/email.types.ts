import { OrderStatus } from '../../generated/prisma/client';
import { OrderNotificationPayload } from '../orders/events/order.events';

export const RESEND_CLIENT = Symbol('RESEND_CLIENT');
export const EMAIL_PROVIDER = 'resend';

/**
 * Future transactional types this module can grow into without changing
 * the Resend send pipeline: WELCOME, PASSWORD_RESET, EMAIL_VERIFICATION,
 * PAYMENT_CONFIRMATION, REFUND_CONFIRMATION, INVOICE, LOW_STOCK,
 * ADMIN_NEW_ORDER, CUSTOMER_SUPPORT, PROMOTIONAL.
 */
export type EmailOrderType =
  | 'ORDER_CONFIRMATION'
  | 'ORDER_STATUS'
  | 'ORDER_SHIPPED'
  | 'ORDER_DELIVERED'
  | 'ORDER_CANCELLED';

export type EmailBrand = {
  name: string;
  supportEmail: string;
  supportPhone: string;
  country: string;
  primaryColor: string;
  accentColor: string;
  backgroundColor: string;
  surfaceColor: string;
  textColor: string;
  mutedColor: string;
  borderColor: string;
};

export type EmailOrderItem = {
  productName: string;
  quantity: number;
  unitPrice: string;
  lineTotal: string;
};

export type EmailShippingAddress = {
  name: string;
  line1: string;
  line2: string | null;
  city: string;
  province: string | null;
  postalCode: string;
  country: string;
  phone: string | null;
};

export type OrderEmailContext = {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  createdAt: Date;
  updatedAt: Date;
  userId: string | null;
  customerName: string;
  customerEmail: string | null;
  items: EmailOrderItem[];
  subtotal: string;
  shippingAmount: string;
  discountAmount: string;
  taxAmount: string;
  total: string;
  shippingAddress: EmailShippingAddress;
  paymentMethod: string;
  deliveryMethodName: string;
  courier: string | null;
  trackingNumber: string | null;
  trackingUrl: string | null;
  notes: string | null;
  cancellationReason: string | null;
};

export type RenderedEmail = {
  subject: string;
  html: string;
  text: string;
};

export type SendEmailInput = {
  type: EmailOrderType;
  to: string;
  subject: string;
  html: string;
  text: string;
  idempotencyKey: string;
  orderId?: string | null;
  customerId?: string | null;
};

export type EmailSendResult = {
  success: boolean;
  skipped?: boolean;
  duplicate?: boolean;
  providerMessageId?: string | null;
  error?: string;
  retryable?: boolean;
};

export type ResendEmailSendPayload = {
  from: string;
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  replyTo?: string | string[];
  tags?: Array<{ name: string; value: string }>;
};

export type ResendEmailSendResponse = {
  data: { id: string } | null;
  error: {
    message: string;
    name?: string;
    statusCode?: number;
  } | null;
};

export type ResendClient = {
  emails: {
    send: (
      payload: ResendEmailSendPayload,
      options?: { idempotencyKey?: string },
    ) => Promise<ResendEmailSendResponse>;
  };
};

export type OrderEmailEventInput = OrderNotificationPayload;

export function emailIdempotencyKey(
  type: EmailOrderType,
  orderId: string,
  status?: OrderStatus,
): string {
  if (type === 'ORDER_STATUS' && status) {
    return `order-status-${orderId}-${status}`;
  }
  switch (type) {
    case 'ORDER_CONFIRMATION':
      return `order-confirmation-${orderId}`;
    case 'ORDER_SHIPPED':
      return `order-shipped-${orderId}`;
    case 'ORDER_DELIVERED':
      return `order-delivered-${orderId}`;
    case 'ORDER_CANCELLED':
      return `order-cancelled-${orderId}`;
    default:
      return `order-status-${orderId}`;
  }
}

export function parseFromAddress(from: string): {
  name: string;
  email: string;
} {
  const match = from.match(/^\s*"?([^"<]+)"?\s*<([^>]+)>\s*$/);
  if (match) {
    return { name: match[1].trim(), email: match[2].trim() };
  }
  return { name: 'National Electronics', email: from.trim() };
}

export function isValidEmail(
  value: string | null | undefined,
): value is string {
  if (!value) {
    return false;
  }
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export const PERMANENT_RESEND_ERROR_NAMES = new Set([
  'validation_error',
  'invalid_api_key',
  'missing_api_key',
  'invalid_idempotency_key',
  'invalid_idempotent_request',
  'not_found',
]);

export function isRetryableResendError(
  statusCode?: number,
  name?: string,
): boolean {
  if (name && PERMANENT_RESEND_ERROR_NAMES.has(name)) {
    return false;
  }
  if (name === 'concurrent_idempotent_requests') {
    return true;
  }
  if (!statusCode) {
    return true;
  }
  if (statusCode === 408 || statusCode === 425 || statusCode === 429) {
    return true;
  }
  return statusCode >= 500;
}
