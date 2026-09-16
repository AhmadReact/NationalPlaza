import {
  BadRequestException,
  Injectable,
  NotFoundException,
  StreamableFile,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { OrderItem, OrderStatus } from '../../generated/prisma/client';
import { ApiResponse } from '../../common/response/api-response.helper';
import {
  CheckoutAddressSnapshotDto,
  CheckoutLineItemDto,
} from '../checkout/dto/checkout.dto';
import { LookupGuestOrderDto } from './dto/lookup-guest-order.dto';
import { OrderResponseDto } from './dto/order-response.dto';
import { QueryOrdersDto } from './dto/query-orders.dto';
import {
  ORDER_STATUS_CHANGED_EVENT,
  OrderStatusChangedEvent,
  toOrderNotificationPayload,
} from './events/order.events';
import { InvoiceService } from './invoice.service';
import {
  canTransitionOrderStatus,
  ORDER_STATUS_TRANSITIONS,
  STOCK_RESTORE_STATUSES,
} from './order-status';
import {
  OrderRepository,
  OrderShippingFields,
  OrderWithItems,
} from './repositories/order.repository';
import {
  isShippingPending,
  recalculateOrderTotal,
  SHIPPING_PENDING_MESSAGE,
} from './shipping';

@Injectable()
export class OrdersService {
  constructor(
    private readonly orderRepository: OrderRepository,
    private readonly invoiceService: InvoiceService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async findMyOrders(userId: string, query: QueryOrdersDto = {}) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const { items, total } = await this.orderRepository.findPaginated({
      page,
      limit,
      userId,
      status: query.status,
      search: query.search?.trim(),
    });

    return ApiResponse.paginated(
      items.map((order) => this.toOrderResponse(order)),
      { page, limit, total },
      'Orders fetched successfully',
    );
  }

  async findMyOrder(userId: string, orderId: string) {
    const order = await this.orderRepository.findByIdForUser(orderId, userId);
    if (!order) {
      throw new NotFoundException('Order not found');
    }
    return ApiResponse.success(
      this.toOrderResponse(order),
      'Order fetched successfully',
    );
  }

  async findGuestOrder(orderId: string) {
    const order = await this.orderRepository.findGuestById(orderId);
    if (!order) {
      throw new NotFoundException('Order not found');
    }
    return ApiResponse.success(
      this.toOrderResponse(order),
      'Order fetched successfully',
    );
  }

  async lookupGuestOrder(dto: LookupGuestOrderDto) {
    const order = await this.orderRepository.findGuestByOrderNumberAndEmail(
      dto.orderNumber,
      dto.email,
    );
    if (!order) {
      throw new NotFoundException('Order not found');
    }
    return ApiResponse.success(
      this.toOrderResponse(order),
      'Order fetched successfully',
    );
  }

  async findAll(query: QueryOrdersDto = {}) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const { items, total } = await this.orderRepository.findPaginated({
      page,
      limit,
      status: query.status,
      search: query.search?.trim(),
    });

    return ApiResponse.paginated(
      items.map((order) => this.toOrderResponse(order)),
      { page, limit, total },
      'Orders fetched successfully',
    );
  }

  async findOne(orderId: string) {
    const order = await this.orderRepository.findById(orderId);
    if (!order) {
      throw new NotFoundException('Order not found');
    }
    return ApiResponse.success(
      this.toOrderResponse(order),
      'Order fetched successfully',
    );
  }

  async updateStatus(
    orderId: string,
    status: OrderStatus,
    extras?: OrderShippingFields & { shippingAmount?: number },
  ) {
    const existing = await this.orderRepository.findById(orderId);
    if (!existing) {
      throw new NotFoundException('Order not found');
    }

    this.assertTransition(existing.status, status);

    const confirming =
      existing.status === OrderStatus.PENDING &&
      status === OrderStatus.CONFIRMED;
    const amounts = this.resolveConfirmAmounts(
      existing,
      extras?.shippingAmount,
      confirming,
    );
    const shipping: OrderShippingFields = {
      courier: extras?.courier,
      trackingNumber: extras?.trackingNumber,
      trackingUrl: extras?.trackingUrl,
    };
    const shippingChanged = this.hasShippingChanges(existing, shipping);
    const amountsChanged =
      amounts !== undefined &&
      (Number(existing.shippingAmount) !== amounts.shippingAmount ||
        Number(existing.total) !== amounts.total);

    if (existing.status === status && !shippingChanged && !amountsChanged) {
      return ApiResponse.updated(
        this.toOrderResponse(existing),
        `Order status updated to ${status}`,
      );
    }

    const order = await this.orderRepository.updateStatus(orderId, status, {
      restoreStock: STOCK_RESTORE_STATUSES.includes(status),
      shipping: shippingChanged ? shipping : undefined,
      amounts,
    });

    if (existing.status !== order.status) {
      this.eventEmitter.emit(
        ORDER_STATUS_CHANGED_EVENT,
        new OrderStatusChangedEvent(
          toOrderNotificationPayload(order),
          existing.status,
          order.status,
        ),
      );
    } else if (shippingChanged && order.status === OrderStatus.SHIPPED) {
      this.eventEmitter.emit(
        ORDER_STATUS_CHANGED_EVENT,
        new OrderStatusChangedEvent(
          toOrderNotificationPayload(order),
          existing.status,
          order.status,
        ),
      );
    }

    return ApiResponse.updated(
      this.toOrderResponse(order),
      `Order status updated to ${status}`,
    );
  }

  async cancelMyOrder(userId: string, orderId: string) {
    const existing = await this.orderRepository.findByIdForUser(
      orderId,
      userId,
    );
    if (!existing) {
      throw new NotFoundException('Order not found');
    }

    if (
      existing.status !== OrderStatus.PENDING &&
      existing.status !== OrderStatus.CONFIRMED
    ) {
      throw new BadRequestException(
        'Only PENDING or CONFIRMED orders can be cancelled by the customer',
      );
    }

    this.assertTransition(existing.status, OrderStatus.CANCELLED);

    const order = await this.orderRepository.updateStatus(
      orderId,
      OrderStatus.CANCELLED,
      { restoreStock: true },
    );

    this.eventEmitter.emit(
      ORDER_STATUS_CHANGED_EVENT,
      new OrderStatusChangedEvent(
        toOrderNotificationPayload(order),
        existing.status,
        order.status,
      ),
    );

    return ApiResponse.updated(
      this.toOrderResponse(order),
      'Order cancelled successfully',
    );
  }

  async listStatuses() {
    return ApiResponse.success(
      Object.values(OrderStatus).map((status) => ({
        status,
        next: ORDER_STATUS_TRANSITIONS[status],
      })),
      'Order statuses fetched successfully',
    );
  }

  async getMyInvoice(userId: string, orderId: string): Promise<StreamableFile> {
    const order = await this.orderRepository.findByIdForUser(orderId, userId);
    if (!order) {
      throw new NotFoundException('Order not found');
    }
    return this.toInvoiceFile(order);
  }

  async getInvoice(orderId: string): Promise<StreamableFile> {
    const order = await this.orderRepository.findById(orderId);
    if (!order) {
      throw new NotFoundException('Order not found');
    }
    return this.toInvoiceFile(order);
  }

  toOrderResponse(order: OrderWithItems): OrderResponseDto {
    return {
      id: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      items: order.items.map((item) => this.toLineItem(item)),
      subtotal: Number(order.subtotal),
      couponCode: order.couponCode,
      discountAmount: Number(order.discountAmount),
      deliveryMethodName: order.deliveryMethodName,
      shippingAmount: Number(order.shippingAmount),
      shippingPending: isShippingPending(
        order.status,
        Number(order.shippingAmount),
      ),
      shippingMessage: isShippingPending(
        order.status,
        Number(order.shippingAmount),
      )
        ? SHIPPING_PENDING_MESSAGE
        : null,
      taxRate: Number(order.taxRate),
      taxAmount: Number(order.taxAmount),
      total: Number(order.total),
      shippingAddress: this.toShippingSnapshot(order),
      billingAddress: this.toBillingSnapshot(order),
      billingSameAsShipping: order.billingSameAsShipping,
      notes: order.notes,
      guestEmail: order.guestEmail,
      guestPhone: order.guestPhone,
      courier: order.courier,
      trackingNumber: order.trackingNumber,
      trackingUrl: order.trackingUrl,
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
    };
  }

  private async toInvoiceFile(order: OrderWithItems): Promise<StreamableFile> {
    const pdf = await this.invoiceService.generatePdf(order);
    const filename = `invoice-${order.orderNumber}.pdf`;

    return new StreamableFile(pdf, {
      type: 'application/pdf',
      disposition: `attachment; filename="${filename}"`,
      length: pdf.length,
    });
  }

  private resolveConfirmAmounts(
    existing: OrderWithItems,
    shippingAmount: number | undefined,
    confirming: boolean,
  ): { shippingAmount: number; total: number } | undefined {
    if (confirming && shippingAmount === undefined) {
      if (Number(existing.shippingAmount) > 0) {
        return undefined;
      }
      throw new BadRequestException(
        'shippingAmount is required when confirming an order',
      );
    }

    if (shippingAmount === undefined) {
      return undefined;
    }

    if (!Number.isFinite(shippingAmount) || shippingAmount < 0) {
      throw new BadRequestException('shippingAmount must be 0 or greater');
    }

    const roundedShipping = Number(shippingAmount.toFixed(2));
    return {
      shippingAmount: roundedShipping,
      total: recalculateOrderTotal({
        subtotal: Number(existing.subtotal),
        discountAmount: Number(existing.discountAmount),
        taxAmount: Number(existing.taxAmount),
        shippingAmount: roundedShipping,
      }),
    };
  }

  private assertTransition(from: OrderStatus, to: OrderStatus): void {
    if (!canTransitionOrderStatus(from, to)) {
      throw new BadRequestException(
        `Cannot transition order from ${from} to ${to}. Allowed: ${
          ORDER_STATUS_TRANSITIONS[from].join(', ') || 'none'
        }`,
      );
    }
  }

  private hasShippingChanges(
    existing: OrderWithItems,
    shipping?: OrderShippingFields,
  ): boolean {
    if (!shipping) {
      return false;
    }

    const nextCourier =
      shipping.courier !== undefined ? shipping.courier : existing.courier;
    const nextTrackingNumber =
      shipping.trackingNumber !== undefined
        ? shipping.trackingNumber
        : existing.trackingNumber;
    const nextTrackingUrl =
      shipping.trackingUrl !== undefined
        ? shipping.trackingUrl
        : existing.trackingUrl;

    return (
      nextCourier !== existing.courier ||
      nextTrackingNumber !== existing.trackingNumber ||
      nextTrackingUrl !== existing.trackingUrl
    );
  }

  private toLineItem(item: OrderItem): CheckoutLineItemDto {
    return {
      productId: item.productId ?? '',
      productName: item.productName,
      sku: item.sku,
      quantity: item.quantity,
      unitPrice: Number(item.unitPrice),
      lineTotal: Number(item.lineTotal),
    };
  }

  private toShippingSnapshot(
    order: OrderWithItems,
  ): CheckoutAddressSnapshotDto {
    return {
      fullName: order.shippingFullName,
      phone: order.shippingPhone,
      line1: order.shippingLine1,
      line2: order.shippingLine2,
      city: order.shippingCity,
      state: order.shippingState,
      postalCode: order.shippingPostalCode,
      country: order.shippingCountry,
    };
  }

  private toBillingSnapshot(order: OrderWithItems): CheckoutAddressSnapshotDto {
    return {
      fullName: order.billingFullName,
      phone: order.billingPhone,
      line1: order.billingLine1,
      line2: order.billingLine2,
      city: order.billingCity,
      state: order.billingState,
      postalCode: order.billingPostalCode,
      country: order.billingCountry,
    };
  }
}
