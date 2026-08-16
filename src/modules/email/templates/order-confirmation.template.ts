import { EmailBrand, OrderEmailContext, RenderedEmail } from '../email.types';
import { kvRow, sectionHeading, wrapEmailLayout } from './email-layout';
import {
  escapeHtml,
  formatAddressLines,
  formatMoney,
  formatOrderDate,
  formatStatusLabel,
} from './format';

export function renderOrderConfirmationEmail(
  data: OrderEmailContext,
  brand: EmailBrand,
  orderUrl: string,
): RenderedEmail {
  const subject = `Order Confirmation - ${brand.name} - #${data.orderNumber}`;
  const itemRows = data.items
    .map(
      (item) => `
                <tr>
                  <td style="padding:10px 0;border-bottom:1px solid ${brand.borderColor};color:${brand.textColor};font-size:14px;">
                    <strong>${escapeHtml(item.productName)}</strong><br>
                    <span style="color:${brand.mutedColor};">Qty: ${item.quantity} · ${escapeHtml(formatMoney(item.unitPrice))}</span>
                  </td>
                  <td style="padding:10px 0;border-bottom:1px solid ${brand.borderColor};color:${brand.textColor};font-size:14px;text-align:right;white-space:nowrap;">${escapeHtml(formatMoney(item.lineTotal))}</td>
                </tr>`,
    )
    .join('');

  const addressHtml = formatAddressLines(data.shippingAddress)
    .map((line) => escapeHtml(line))
    .join('<br>');

  const html = wrapEmailLayout({
    brand,
    preheader: `Thank you for your order #${data.orderNumber}.`,
    eyebrow: 'Order confirmed',
    heading: 'Order Confirmed',
    introHtml: `<p style="margin:0 0 8px 0;font-size:15px;line-height:1.6;">Hello ${escapeHtml(data.customerName)},</p>
              <p style="margin:0;font-size:15px;line-height:1.6;">Thank you for your order. Your order <strong>#${escapeHtml(data.orderNumber)}</strong> has been successfully placed.</p>`,
    bodyHtml: `
              ${sectionHeading('Order details', brand)}
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                ${kvRow('Order number', `#${data.orderNumber}`, brand)}
                ${kvRow('Order date', formatOrderDate(data.createdAt), brand)}
                ${kvRow('Order status', formatStatusLabel(data.status), brand)}
                ${kvRow('Payment method', data.paymentMethod, brand)}
              </table>
              ${sectionHeading('Order items', brand)}
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                ${itemRows}
              </table>
              ${sectionHeading('Order summary', brand)}
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                ${kvRow('Subtotal', formatMoney(data.subtotal), brand)}
                ${kvRow('Shipping', formatMoney(data.shippingAmount), brand)}
                ${kvRow('Discount', formatMoney(data.discountAmount), brand)}
                ${Number(data.taxAmount) > 0 ? kvRow('Tax', formatMoney(data.taxAmount), brand) : ''}
                ${kvRow('Total', formatMoney(data.total), brand)}
              </table>
              ${sectionHeading('Shipping address', brand)}
              <p style="margin:0;font-size:14px;line-height:1.6;color:${brand.textColor};">${addressHtml}</p>
    `,
    cta: { label: 'View Order', url: orderUrl },
  });

  const itemLines = data.items
    .map(
      (item) =>
        `- ${item.productName} x${item.quantity} @ ${formatMoney(item.unitPrice)} = ${formatMoney(item.lineTotal)}`,
    )
    .join('\n');

  const text = [
    `${brand.name}`,
    '',
    `Hello ${data.customerName},`,
    '',
    'Thank you for your order.',
    '',
    `Order Number: #${data.orderNumber}`,
    `Order Date: ${formatOrderDate(data.createdAt)}`,
    `Order Status: ${formatStatusLabel(data.status)}`,
    `Payment Method: ${data.paymentMethod}`,
    '',
    'Products:',
    itemLines,
    '',
    'Order Summary:',
    `Subtotal: ${formatMoney(data.subtotal)}`,
    `Shipping: ${formatMoney(data.shippingAmount)}`,
    `Discount: ${formatMoney(data.discountAmount)}`,
    Number(data.taxAmount) > 0 ? `Tax: ${formatMoney(data.taxAmount)}` : '',
    `Total: ${formatMoney(data.total)}`,
    '',
    'Shipping Address:',
    ...formatAddressLines(data.shippingAddress),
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
