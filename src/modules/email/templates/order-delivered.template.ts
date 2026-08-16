import { EmailBrand, OrderEmailContext, RenderedEmail } from '../email.types';
import { kvRow, sectionHeading, wrapEmailLayout } from './email-layout';
import { escapeHtml, formatOrderDate } from './format';

export function renderOrderDeliveredEmail(
  data: OrderEmailContext,
  brand: EmailBrand,
  orderUrl: string,
): RenderedEmail {
  const subject = `Order Delivered - ${brand.name} - #${data.orderNumber}`;

  const html = wrapEmailLayout({
    brand,
    preheader: `Order #${data.orderNumber} has been delivered.`,
    eyebrow: 'Delivered',
    heading: 'Your order has been delivered',
    introHtml: `<p style="margin:0 0 8px 0;font-size:15px;line-height:1.6;">Hello ${escapeHtml(data.customerName)},</p>
              <p style="margin:0;font-size:15px;line-height:1.6;">Order <strong>#${escapeHtml(data.orderNumber)}</strong> has been delivered. We hope you enjoy your purchase.</p>`,
    bodyHtml: `
              ${sectionHeading('Order details', brand)}
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                ${kvRow('Order number', `#${data.orderNumber}`, brand)}
                ${kvRow('Delivered', formatOrderDate(data.updatedAt), brand)}
              </table>
    `,
    cta: { label: 'View Order', url: orderUrl },
  });

  const text = [
    `${brand.name}`,
    '',
    `Hello ${data.customerName},`,
    '',
    `Your order #${data.orderNumber} has been delivered.`,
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
