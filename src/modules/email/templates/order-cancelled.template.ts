import { EmailBrand, OrderEmailContext, RenderedEmail } from '../email.types';
import { kvRow, sectionHeading, wrapEmailLayout } from './email-layout';
import { escapeHtml, formatOrderDate } from './format';

export function renderOrderCancelledEmail(
  data: OrderEmailContext,
  brand: EmailBrand,
  orderUrl: string,
): RenderedEmail {
  const subject = `Order Cancelled - ${brand.name} - #${data.orderNumber}`;
  const reason = data.cancellationReason?.trim();

  const html = wrapEmailLayout({
    brand,
    preheader: `Order #${data.orderNumber} has been cancelled.`,
    eyebrow: 'Cancelled',
    heading: 'Your order has been cancelled',
    introHtml: `<p style="margin:0 0 8px 0;font-size:15px;line-height:1.6;">Hello ${escapeHtml(data.customerName)},</p>
              <p style="margin:0;font-size:15px;line-height:1.6;">Order <strong>#${escapeHtml(data.orderNumber)}</strong> has been cancelled.${reason ? ' See the reason below.' : ''}</p>`,
    bodyHtml: `
              ${sectionHeading('Order details', brand)}
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                ${kvRow('Order number', `#${data.orderNumber}`, brand)}
                ${kvRow('Cancelled', formatOrderDate(data.updatedAt), brand)}
              </table>
              ${
                reason
                  ? `${sectionHeading('Cancellation reason', brand)}
              <p style="margin:0;font-size:14px;line-height:1.6;color:${brand.textColor};">${escapeHtml(reason)}</p>`
                  : ''
              }
    `,
    cta: { label: 'View Order', url: orderUrl },
  });

  const text = [
    `${brand.name}`,
    '',
    `Hello ${data.customerName},`,
    '',
    `Your order #${data.orderNumber} has been cancelled.`,
    reason ? `Reason: ${reason}` : '',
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
