import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import PDFDocument from 'pdfkit';
import { OrderWithItems } from './repositories/order.repository';
import { isShippingPending } from './shipping';

type InvoiceCompany = {
  companyName: string;
  companyAddress: string;
  companyCity: string;
  companyCountry: string;
  companyEmail: string;
  companyPhone: string;
  companyTaxId: string;
};

@Injectable()
export class InvoiceService {
  constructor(private readonly configService: ConfigService) {}

  async generatePdf(order: OrderWithItems): Promise<Buffer> {
    const company = this.configService.getOrThrow<InvoiceCompany>('invoice');

    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({
        size: 'A4',
        margin: 50,
        info: {
          Title: `Invoice ${order.orderNumber}`,
          Author: company.companyName,
        },
      });

      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      this.render(doc, order, company);
      doc.end();
    });
  }

  private render(
    doc: PDFKit.PDFDocument,
    order: OrderWithItems,
    company: InvoiceCompany,
  ): void {
    const pageWidth =
      doc.page.width - doc.page.margins.left - doc.page.margins.right;
    let y = doc.page.margins.top;

    doc
      .font('Helvetica-Bold')
      .fontSize(20)
      .fillColor('#111827')
      .text(company.companyName, doc.page.margins.left, y);

    doc
      .font('Helvetica-Bold')
      .fontSize(18)
      .fillColor('#111827')
      .text('INVOICE', doc.page.margins.left, y, {
        width: pageWidth,
        align: 'right',
      });

    y += 28;

    doc
      .font('Helvetica')
      .fontSize(9)
      .fillColor('#4b5563')
      .text(company.companyAddress, doc.page.margins.left, y)
      .text(company.companyCity)
      .text(company.companyCountry)
      .text(company.companyEmail)
      .text(company.companyPhone);

    if (company.companyTaxId) {
      doc.text(`Tax ID: ${company.companyTaxId}`);
    }

    const metaX = doc.page.margins.left + pageWidth / 2;
    doc
      .font('Helvetica')
      .fontSize(9)
      .fillColor('#111827')
      .text(`Invoice #: ${order.orderNumber}`, metaX, y, {
        width: pageWidth / 2,
        align: 'right',
      })
      .text(`Date: ${this.formatDate(order.createdAt)}`, {
        width: pageWidth / 2,
        align: 'right',
      })
      .text(`Status: ${order.status}`, {
        width: pageWidth / 2,
        align: 'right',
      });

    y = Math.max(doc.y, y + 70) + 16;

    doc
      .moveTo(doc.page.margins.left, y)
      .lineTo(doc.page.margins.left + pageWidth, y)
      .strokeColor('#e5e7eb')
      .stroke();

    y += 18;

    const colWidth = pageWidth / 2 - 10;
    this.drawAddressBlock(
      doc,
      'Bill To',
      {
        fullName: order.billingFullName,
        phone: order.billingPhone,
        line1: order.billingLine1,
        line2: order.billingLine2,
        city: order.billingCity,
        state: order.billingState,
        postalCode: order.billingPostalCode,
        country: order.billingCountry,
      },
      doc.page.margins.left,
      y,
      colWidth,
    );

    this.drawAddressBlock(
      doc,
      'Ship To',
      {
        fullName: order.shippingFullName,
        phone: order.shippingPhone,
        line1: order.shippingLine1,
        line2: order.shippingLine2,
        city: order.shippingCity,
        state: order.shippingState,
        postalCode: order.shippingPostalCode,
        country: order.shippingCountry,
      },
      doc.page.margins.left + colWidth + 20,
      y,
      colWidth,
    );

    y = Math.max(doc.y, y + 90) + 20;

    const columns = {
      item: doc.page.margins.left,
      sku: doc.page.margins.left + 210,
      qty: doc.page.margins.left + 320,
      price: doc.page.margins.left + 370,
      total: doc.page.margins.left + 450,
    };

    doc.rect(doc.page.margins.left, y - 4, pageWidth, 22).fill('#f3f4f6');

    doc
      .fillColor('#111827')
      .font('Helvetica-Bold')
      .fontSize(9)
      .text('Item', columns.item + 4, y + 2, { width: 200 })
      .text('SKU', columns.sku, y + 2, { width: 100 })
      .text('Qty', columns.qty, y + 2, { width: 40, align: 'right' })
      .text('Price', columns.price, y + 2, { width: 70, align: 'right' })
      .text('Total', columns.total, y + 2, { width: 70, align: 'right' });

    y += 26;

    for (const item of order.items) {
      if (y > doc.page.height - 160) {
        doc.addPage();
        y = doc.page.margins.top;
      }

      const nameHeight = doc.heightOfString(item.productName, {
        width: 200,
      });
      const rowHeight = Math.max(16, nameHeight);

      doc
        .font('Helvetica')
        .fontSize(9)
        .fillColor('#111827')
        .text(item.productName, columns.item + 4, y, { width: 200 })
        .text(item.sku, columns.sku, y, { width: 100 })
        .text(String(item.quantity), columns.qty, y, {
          width: 40,
          align: 'right',
        })
        .text(this.money(Number(item.unitPrice)), columns.price, y, {
          width: 70,
          align: 'right',
        })
        .text(this.money(Number(item.lineTotal)), columns.total, y, {
          width: 70,
          align: 'right',
        });

      y += rowHeight + 8;
    }

    y += 8;
    doc
      .moveTo(doc.page.margins.left, y)
      .lineTo(doc.page.margins.left + pageWidth, y)
      .strokeColor('#e5e7eb')
      .stroke();

    y += 16;

    const summaryX = doc.page.margins.left + pageWidth - 220;
    const summaryRows: Array<[string, string, boolean?]> = [
      ['Subtotal', this.money(Number(order.subtotal))],
    ];

    if (Number(order.discountAmount) > 0) {
      const couponLabel = order.couponCode
        ? `Discount (${order.couponCode})`
        : 'Discount';
      summaryRows.push([
        couponLabel,
        `-${this.money(Number(order.discountAmount))}`,
      ]);
    }

    summaryRows.push(
      [
        `Shipping (${order.deliveryMethodName})`,
        isShippingPending(order.status, Number(order.shippingAmount))
          ? 'To be confirmed'
          : this.money(Number(order.shippingAmount)),
      ],
      [
        `Tax (${(Number(order.taxRate) * 100).toFixed(2)}%)`,
        this.money(Number(order.taxAmount)),
      ],
      ['Total', this.money(Number(order.total)), true],
    );

    for (const [label, value, bold] of summaryRows) {
      doc
        .font(bold ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(bold ? 11 : 9)
        .fillColor('#111827')
        .text(label, summaryX, y, { width: 120 })
        .text(value, summaryX + 120, y, { width: 100, align: 'right' });
      y += bold ? 20 : 16;
    }

    if (order.notes) {
      y += 16;
      doc
        .font('Helvetica-Bold')
        .fontSize(9)
        .fillColor('#111827')
        .text('Notes', doc.page.margins.left, y);
      y += 14;
      doc
        .font('Helvetica')
        .fontSize(9)
        .fillColor('#4b5563')
        .text(order.notes, doc.page.margins.left, y, { width: pageWidth });
    }

    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor('#9ca3af')
      .text(
        `Thank you for your business. Generated ${this.formatDate(new Date())}.`,
        doc.page.margins.left,
        doc.page.height - 60,
        { width: pageWidth, align: 'center' },
      );
  }

  private drawAddressBlock(
    doc: PDFKit.PDFDocument,
    title: string,
    address: {
      fullName: string;
      phone: string | null;
      line1: string;
      line2: string | null;
      city: string;
      state: string | null;
      postalCode: string;
      country: string;
    },
    x: number,
    y: number,
    width: number,
  ): void {
    doc
      .font('Helvetica-Bold')
      .fontSize(10)
      .fillColor('#111827')
      .text(title, x, y, { width });

    doc
      .font('Helvetica')
      .fontSize(9)
      .fillColor('#374151')
      .text(address.fullName, x, y + 16, { width });

    if (address.phone) {
      doc.text(address.phone, { width });
    }

    doc.text(address.line1, { width });
    if (address.line2) {
      doc.text(address.line2, { width });
    }

    const cityLine = [address.city, address.state, address.postalCode]
      .filter(Boolean)
      .join(', ');
    doc.text(cityLine, { width });
    doc.text(address.country, { width });
  }

  private money(amount: number): string {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(amount);
  }

  private formatDate(date: Date): string {
    return new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
    }).format(date);
  }
}
