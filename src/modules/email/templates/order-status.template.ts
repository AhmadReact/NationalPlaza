import { OrderStatus } from '../../../generated/prisma/client';
import { EmailBrand, OrderEmailContext, RenderedEmail } from '../email.types';
import { kvRow, sectionHeading, wrapEmailLayout } from './email-layout';
import { escapeHtml, formatOrderDate, formatStatusLabel } from './format';

export function renderOrderStatusEmail(
  data: OrderEmailContext,
  brand: EmailBrand,
  orderUrl: string,
  previousStatus?: OrderStatus,
): RenderedEmail {
  const statusLabel = formatStatusLabel(data.status);
  const subject = `Order Update - ${brand.name} - #${data.orderNumber} is ${statusLabel}`;
  const message = statusMessage(data.status);

  const html = wrapEmailLayout({
    brand,
    preheader: `Order #${data.orderNumber} is now ${statusLabel}.`,
    eyebrow: 'Order update',
    heading: `Order ${statusLabel}`,
    introHtml: `<p style="margin:0 0 8px 0;font-size:15px;line-height:1.6;">Hello ${escapeHtml(data.customerName)},</p>
              <p style="margin:0;font-size:15px;line-height:1.6;">${escapeHtml(message)}</p>`,
    bodyHtml: `
              ${sectionHeading('Order details', brand)}
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                ${kvRow('Order number', `#${data.orderNumber}`, brand)}
                ${kvRow('Current status', statusLabel, brand)}
                ${previousStatus ? kvRow('Previous status', formatStatusLabel(previousStatus), brand) : ''}
                ${kvRow('Updated', formatOrderDate(data.updatedAt), brand)}
              </table>
    `,
    cta: { label: 'View Order', url: orderUrl },
  });

  const text = [
    `${brand.name}`,
    '',
    `Hello ${data.customerName},`,
    '',
    message,
    '',
    `Order Number: #${data.orderNumber}`,
    `Current status: ${statusLabel}`,
    previousStatus
      ? `Previous status: ${formatStatusLabel(previousStatus)}`
      : '',
    `Updated: ${formatOrderDate(data.updatedAt)}`,
    '',
    `View order: ${orderUrl}`,
    '',
    'Need help?',
    brand.supportEmail,
    brand.supportPhone,
    `${brand.name}`,
    brand.country,
  ]
    .filter((line) => line !== '')
    .join('\n');

  return { subject, html, text };
}

function statusMessage(status: OrderStatus): string {
  switch (status) {
    case OrderStatus.PENDING:
      return 'We have received your order and it is waiting to be confirmed.';
    case OrderStatus.PAID:
      return 'Your order has been confirmed. We are getting it ready.';
    case OrderStatus.PACKED:
      return 'Your order is being processed and packed for shipment.';
    case OrderStatus.SHIPPED:
      return 'Your order has been shipped.';
    case OrderStatus.DELIVERED:
      return 'Your order has been delivered.';
    case OrderStatus.CANCELLED:
      return 'Your order has been cancelled.';
    case OrderStatus.RETURNED:
      return 'Your return has been recorded.';
    default:
      return 'Your order status has been updated.';
  }
}
