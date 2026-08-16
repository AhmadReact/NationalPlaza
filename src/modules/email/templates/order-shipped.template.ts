import { EmailBrand, OrderEmailContext, RenderedEmail } from '../email.types';
import { kvRow, sectionHeading, wrapEmailLayout } from './email-layout';
import { escapeHtml, formatOrderDate } from './format';

export function renderOrderShippedEmail(
  data: OrderEmailContext,
  brand: EmailBrand,
  orderUrl: string,
): RenderedEmail {
  const subject = `Order Shipped - ${brand.name} - #${data.orderNumber}`;
  const courier = data.courier?.trim() || data.deliveryMethodName;
  const trackingNumber = data.trackingNumber?.trim() || 'Not available';
  const trackingUrl = data.trackingUrl?.trim() || null;
  const trackingHtml = trackingUrl
    ? `<a href="${escapeHtml(trackingUrl)}" style="color:${brand.accentColor};">${escapeHtml(trackingNumber)}</a>`
    : escapeHtml(trackingNumber);

  const html = wrapEmailLayout({
    brand,
    preheader: `Order #${data.orderNumber} is on the way.`,
    eyebrow: 'Shipped',
    heading: 'Your order is on the way',
    introHtml: `<p style="margin:0 0 8px 0;font-size:15px;line-height:1.6;">Hello ${escapeHtml(data.customerName)},</p>
              <p style="margin:0;font-size:15px;line-height:1.6;">Good news — order <strong>#${escapeHtml(data.orderNumber)}</strong> has been shipped.</p>`,
    bodyHtml: `
              ${sectionHeading('Shipping details', brand)}
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                ${kvRow('Order number', `#${data.orderNumber}`, brand)}
                ${kvRow('Shipped', formatOrderDate(data.updatedAt), brand)}
                ${kvRow('Courier', courier, brand)}
                <tr>
                  <td style="padding:6px 0;color:${brand.mutedColor};font-size:14px;">Tracking number</td>
                  <td style="padding:6px 0;color:${brand.textColor};font-size:14px;text-align:right;font-weight:bold;">${trackingHtml}</td>
                </tr>
              </table>
    `,
    cta: { label: 'View Order', url: orderUrl },
  });

  const text = [
    `${brand.name}`,
    '',
    `Hello ${data.customerName},`,
    '',
    `Your order #${data.orderNumber} has been shipped.`,
    '',
    `Courier: ${courier}`,
    `Tracking number: ${trackingNumber}`,
    trackingUrl ? `Tracking URL: ${trackingUrl}` : '',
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
