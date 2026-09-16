import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  Address,
  OrderItem,
  OrderStatus,
  Prisma,
  ProductStatus,
} from '../../generated/prisma/client';
import { ApiResponse } from '../../common/response/api-response.helper';
import { CartService } from '../cart/cart.service';
import { CartWithItems } from '../cart/repositories/cart.repository';
import { CouponsService } from '../coupons/coupons.service';
import { AddressRepository } from '../customer/repositories/address.repository';
import { DeliveryMethodRepository } from '../delivery/repositories/delivery-method.repository';
import { CheckoutOtpService } from './checkout-otp.service';
import {
  CheckoutAddressInputDto,
  CheckoutAddressSnapshotDto,
  CheckoutLineItemDto,
  CheckoutRequestDto,
  GuestCheckoutRequestDto,
  OrderSummaryDto,
  PlaceOrderRequestDto,
  GuestPlaceOrderRequestDto,
} from './dto/checkout.dto';
import { OrderResponseDto } from '../orders/dto/order-response.dto';
import {
  ORDER_CREATED_EVENT,
  OrderCreatedEvent,
  toOrderNotificationPayload,
} from '../orders/events/order.events';
import {
  OrderRepository,
  OrderWithItems,
} from '../orders/repositories/order.repository';
import {
  isShippingPending,
  SHIPPING_PENDING_MESSAGE,
} from '../orders/shipping';
import { LcsQuoteService } from '../lcs/lcs-quote.service';
import { LcsShippingBreakdown } from '../lcs/lcs.types';
import { normalizePhoneNumber } from '../whatsapp/utils/phone.util';

type AddressFields = {
  fullName: string;
  phone: string | null;
  line1: string;
  line2: string | null;
  city: string;
  state: string | null;
  postalCode: string;
  country: string;
};

type BuiltSummary = {
  summary: OrderSummaryDto;
  shippingAddress: AddressFields;
  billingAddress: AddressFields;
  deliveryMethodId: string;
  courier: string | null;
  couponId: string | null;
  cart: CartWithItems;
  guestEmail?: string | null;
  guestPhone?: string | null;
};

@Injectable()
export class CheckoutService {
  constructor(
    private readonly cartService: CartService,
    private readonly addressRepository: AddressRepository,
    private readonly deliveryMethodRepository: DeliveryMethodRepository,
    private readonly couponsService: CouponsService,
    private readonly orderRepository: OrderRepository,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    private readonly checkoutOtpService: CheckoutOtpService,
    private readonly lcsQuoteService: LcsQuoteService,
  ) {}

  async preview(userId: string, dto: CheckoutRequestDto) {
    const built = await this.buildCustomerSummary(userId, dto);
    return ApiResponse.success(
      built.summary,
      'Checkout summary calculated successfully',
    );
  }

  async requestOtp(userId: string, dto: CheckoutRequestDto) {
    const built = await this.buildCustomerSummary(userId, dto);
    const phone = await this.resolveCustomerWhatsAppPhone(userId, built);
    const result = await this.checkoutOtpService.request({ userId }, phone);
    return ApiResponse.success(
      result,
      `OTP sent to WhatsApp ${result.phoneMasked}`,
    );
  }

  async placeOrder(userId: string, dto: PlaceOrderRequestDto) {
    const built = await this.buildCustomerSummary(userId, dto);
    const phone = await this.resolveCustomerWhatsAppPhone(userId, built);
    await this.checkoutOtpService.consume({ userId }, dto.otp, phone);
    return this.persistOrder({
      built,
      userId,
      notes: dto.notes,
      clearCart: () => this.cartService.clearCartItems(userId),
    });
  }

  async previewGuest(dto: GuestCheckoutRequestDto) {
    const built = await this.buildGuestSummary(dto);
    return ApiResponse.success(
      built.summary,
      'Checkout summary calculated successfully',
    );
  }

  async requestGuestOtp(dto: GuestCheckoutRequestDto) {
    const built = await this.buildGuestSummary(dto);
    const phone = this.resolveGuestWhatsAppPhone(dto, built);
    const result = await this.checkoutOtpService.request(
      { guestToken: dto.guestToken },
      phone,
    );
    return ApiResponse.success(
      result,
      `OTP sent to WhatsApp ${result.phoneMasked}`,
    );
  }

  async placeGuestOrder(dto: GuestPlaceOrderRequestDto) {
    const built = await this.buildGuestSummary(dto);
    const phone = this.resolveGuestWhatsAppPhone(dto, built);
    await this.checkoutOtpService.consume(
      { guestToken: dto.guestToken },
      dto.otp,
      phone,
    );
    return this.persistOrder({
      built,
      notes: dto.notes,
      guestEmail: dto.email,
      guestPhone: dto.phone?.trim() || null,
      clearCart: () => this.cartService.consumeGuestCart(dto.guestToken),
    });
  }

  private async persistOrder(params: {
    built: BuiltSummary;
    userId?: string;
    guestEmail?: string | null;
    guestPhone?: string | null;
    notes?: string;
    clearCart: () => Promise<unknown>;
  }) {
    const { built, userId, guestEmail, guestPhone, notes, clearCart } = params;
    const {
      summary,
      shippingAddress,
      billingAddress,
      deliveryMethodId,
      courier,
      couponId,
    } = built;

    try {
      const order = await this.orderRepository.createOrderWithItems({
        userId,
        couponId: couponId ?? undefined,
        discountAmount: summary.discountAmount,
        stockUpdates: summary.items.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
        })),
        items: summary.items.map((item) => ({
          productId: item.productId,
          productName: item.productName,
          sku: item.sku,
          unitPrice: item.unitPrice,
          quantity: item.quantity,
          lineTotal: item.lineTotal,
        })),
        order: {
          orderNumber: this.generateOrderNumber(),
          status: OrderStatus.PENDING,
          subtotal: new Prisma.Decimal(summary.subtotal),
          discountAmount: new Prisma.Decimal(summary.discountAmount),
          shippingAmount: new Prisma.Decimal(summary.shippingAmount),
          taxAmount: new Prisma.Decimal(summary.taxAmount),
          taxRate: new Prisma.Decimal(summary.taxRate),
          total: new Prisma.Decimal(summary.total),
          couponCode: summary.couponCode,
          deliveryMethodName: summary.deliveryMethodName,
          deliveryMethodPrice: new Prisma.Decimal(summary.shippingAmount),
          billingSameAsShipping: summary.billingSameAsShipping,
          shippingFullName: shippingAddress.fullName,
          shippingPhone: shippingAddress.phone,
          shippingLine1: shippingAddress.line1,
          shippingLine2: shippingAddress.line2,
          shippingCity: shippingAddress.city,
          shippingState: shippingAddress.state,
          shippingPostalCode: shippingAddress.postalCode,
          shippingCountry: shippingAddress.country,
          billingFullName: billingAddress.fullName,
          billingPhone: billingAddress.phone,
          billingLine1: billingAddress.line1,
          billingLine2: billingAddress.line2,
          billingCity: billingAddress.city,
          billingState: billingAddress.state,
          billingPostalCode: billingAddress.postalCode,
          billingCountry: billingAddress.country,
          notes: notes?.trim() || null,
          guestEmail: guestEmail ?? null,
          guestPhone: guestPhone ?? null,
          courier,
          ...(userId ? { user: { connect: { id: userId } } } : {}),
          ...(couponId ? { coupon: { connect: { id: couponId } } } : {}),
          deliveryMethod: { connect: { id: deliveryMethodId } },
        },
      });

      await clearCart();

      this.eventEmitter.emit(
        ORDER_CREATED_EVENT,
        new OrderCreatedEvent(toOrderNotificationPayload(order)),
      );

      return ApiResponse.created(
        this.toOrderResponse(order),
        'Order placed successfully',
      );
    } catch (error) {
      if (
        error instanceof Error &&
        error.message.startsWith('INSUFFICIENT_STOCK:')
      ) {
        throw new BadRequestException(
          'One or more items no longer have enough stock',
        );
      }
      if (error instanceof Error && error.message === 'NO_DEFAULT_WAREHOUSE') {
        throw new BadRequestException(
          'Checkout is unavailable: no default warehouse is configured',
        );
      }
      throw error;
    }
  }

  private async buildCustomerSummary(
    userId: string,
    dto: CheckoutRequestDto,
  ): Promise<BuiltSummary> {
    const cart = await this.cartService.getCartEntity(userId);
    this.assertCartReady(cart);

    const shippingAddress = await this.requireAddress(
      userId,
      dto.shippingAddressId,
    );

    const billingSameAsShipping = dto.billingSameAsShipping !== false;
    let billingAddress: Address = shippingAddress;
    if (!billingSameAsShipping) {
      if (!dto.billingAddressId) {
        throw new BadRequestException(
          'billingAddressId is required when billingSameAsShipping is false',
        );
      }
      billingAddress = await this.requireAddress(userId, dto.billingAddressId);
    }

    return this.composeSummary({
      cart,
      shippingAddress: this.fromSavedAddress(shippingAddress),
      billingAddress: this.fromSavedAddress(billingAddress),
      billingSameAsShipping,
      deliveryMethodId: dto.deliveryMethodId,
      couponCode: dto.couponCode,
    });
  }

  private async buildGuestSummary(
    dto: GuestCheckoutRequestDto,
  ): Promise<BuiltSummary> {
    const cart = await this.cartService.getGuestCartEntity(dto.guestToken);
    this.assertCartReady(cart);

    const billingSameAsShipping = dto.billingSameAsShipping !== false;
    const shippingAddress = this.fromInputAddress(dto.shippingAddress);
    let billingAddress = shippingAddress;

    if (!billingSameAsShipping) {
      if (!dto.billingAddress) {
        throw new BadRequestException(
          'billingAddress is required when billingSameAsShipping is false',
        );
      }
      billingAddress = this.fromInputAddress(dto.billingAddress);
    }

    const built = await this.composeSummary({
      cart,
      shippingAddress,
      billingAddress,
      billingSameAsShipping,
      deliveryMethodId: dto.deliveryMethodId,
      couponCode: dto.couponCode,
    });

    built.summary.guestEmail = dto.email;
    built.summary.guestPhone = dto.phone?.trim() || null;
    built.guestEmail = dto.email;
    built.guestPhone = dto.phone?.trim() || null;

    return built;
  }

  private assertCartReady(cart: CartWithItems): void {
    if (!cart.items.length) {
      throw new BadRequestException('Cart is empty');
    }

    for (const item of cart.items) {
      if (
        item.product.deletedAt ||
        item.product.status !== ProductStatus.ACTIVE
      ) {
        throw new BadRequestException(
          `Product "${item.product.name}" is not available`,
        );
      }
      if (item.quantity > item.product.stock) {
        throw new BadRequestException(
          `Only ${item.product.stock} unit(s) available for "${item.product.name}"`,
        );
      }
    }
  }

  private async composeSummary(params: {
    cart: CartWithItems;
    shippingAddress: AddressFields;
    billingAddress: AddressFields;
    billingSameAsShipping: boolean;
    deliveryMethodId: string;
    couponCode?: string;
  }): Promise<BuiltSummary> {
    const deliveryMethod = await this.deliveryMethodRepository.requireActive(
      params.deliveryMethodId,
    );

    const items: CheckoutLineItemDto[] = params.cart.items.map((item) => {
      const unitPrice =
        item.product.salePrice !== null
          ? Number(item.product.salePrice)
          : Number(item.product.price);
      return {
        productId: item.productId,
        productName: item.product.name,
        sku: item.product.sku,
        quantity: item.quantity,
        unitPrice,
        lineTotal: Number((unitPrice * item.quantity).toFixed(2)),
      };
    });

    const subtotal = Number(
      items.reduce((sum, item) => sum + item.lineTotal, 0).toFixed(2),
    );

    let discountAmount = 0;
    let couponCode: string | null = null;
    let couponId: string | null = null;

    if (params.couponCode) {
      const applied = await this.couponsService.applyCoupon(
        params.couponCode,
        subtotal,
      );
      discountAmount = applied.discountAmount;
      couponCode = applied.coupon.code;
      couponId = applied.coupon.id;
    }

    const shippingAmount = 0;
    const taxableAmount = Number(
      Math.max(subtotal - discountAmount, 0).toFixed(2),
    );
    const taxRate = this.getTaxRate();
    const taxAmount = Number((taxableAmount * taxRate).toFixed(2));

    let quotedShipping = shippingAmount;
    let shippingPending = true;
    let shippingMessage: string | null = SHIPPING_PENDING_MESSAGE;
    let shippingBreakdown: LcsShippingBreakdown | undefined;

    if (deliveryMethod.quotesLiveRates) {
      const quote = await this.lcsQuoteService.quote({
        destinationCity: params.shippingAddress.city,
        itemWeights: params.cart.items.map((item) => ({
          quantity: item.quantity,
          weightGrams: item.product.weightGrams,
        })),
        codAmount: Number((taxableAmount + taxAmount).toFixed(2)),
      });
      quotedShipping = quote.breakdown.total;
      shippingPending = false;
      shippingMessage = null;
      shippingBreakdown = quote.breakdown;
    }

    const total = Number(
      (taxableAmount + taxAmount + quotedShipping).toFixed(2),
    );

    const summary: OrderSummaryDto = {
      items,
      subtotal,
      couponCode,
      discountAmount,
      deliveryMethodName: deliveryMethod.name,
      deliveryMethodCode: deliveryMethod.code,
      quotesLiveRates: deliveryMethod.quotesLiveRates,
      shippingAmount: quotedShipping,
      shippingPending,
      shippingMessage,
      shippingBreakdown,
      taxRate,
      taxAmount,
      taxableAmount,
      total,
      shippingAddress: this.toAddressSnapshot(params.shippingAddress),
      billingAddress: this.toAddressSnapshot(params.billingAddress),
      billingSameAsShipping: params.billingSameAsShipping,
    };

    return {
      summary,
      shippingAddress: params.shippingAddress,
      billingAddress: params.billingAddress,
      deliveryMethodId: deliveryMethod.id,
      courier: deliveryMethod.quotesLiveRates
        ? 'Leopards'
        : deliveryMethod.name,
      couponId,
      cart: params.cart,
    };
  }

  private getTaxRate(): number {
    const rate = this.configService.get<number>('checkout.taxRate') ?? 0.08;
    if (Number.isNaN(rate) || rate < 0) {
      return 0;
    }
    return rate;
  }

  private async resolveCustomerWhatsAppPhone(
    userId: string,
    built: BuiltSummary,
  ): Promise<string> {
    const candidates = [
      built.shippingAddress.phone,
      built.billingAddress.phone,
    ];
    const fromAddress = this.firstValidWhatsAppPhone(candidates);
    if (fromAddress) {
      return fromAddress;
    }

    const userPhone = await this.checkoutOtpService.findUserPhone(userId);
    const fromProfile = this.firstValidWhatsAppPhone([userPhone]);
    if (fromProfile) {
      return fromProfile;
    }

    throw new BadRequestException(
      'A valid WhatsApp phone number is required. Add a phone number to your shipping address.',
    );
  }

  private resolveGuestWhatsAppPhone(
    dto: GuestCheckoutRequestDto,
    built: BuiltSummary,
  ): string {
    const phone = this.firstValidWhatsAppPhone([
      dto.phone,
      dto.shippingAddress.phone,
      built.shippingAddress.phone,
      built.guestPhone,
    ]);
    if (phone) {
      return phone;
    }

    throw new BadRequestException(
      'A valid WhatsApp phone number is required to verify your order',
    );
  }

  private firstValidWhatsAppPhone(
    candidates: Array<string | null | undefined>,
  ): string | null {
    for (const candidate of candidates) {
      const normalized = normalizePhoneNumber(candidate);
      if (normalized) {
        return normalized;
      }
    }
    return null;
  }

  private async requireAddress(
    userId: string,
    addressId: string,
  ): Promise<Address> {
    const address = await this.addressRepository.findByIdForUser(
      addressId,
      userId,
    );
    if (!address) {
      throw new NotFoundException('Address not found');
    }
    return address;
  }

  private fromSavedAddress(address: Address): AddressFields {
    return {
      fullName: address.fullName,
      phone: address.phone,
      line1: address.line1,
      line2: address.line2,
      city: address.city,
      state: address.state,
      postalCode: address.postalCode,
      country: address.country,
    };
  }

  private fromInputAddress(input: CheckoutAddressInputDto): AddressFields {
    return {
      fullName: input.fullName.trim(),
      phone: input.phone?.trim() || null,
      line1: input.line1.trim(),
      line2: input.line2?.trim() || null,
      city: input.city.trim(),
      state: input.state?.trim() || null,
      postalCode: input.postalCode?.trim() || '',
      country: (input.country ?? 'US').trim().toUpperCase(),
    };
  }

  private toAddressSnapshot(
    address: AddressFields,
  ): CheckoutAddressSnapshotDto {
    return {
      fullName: address.fullName,
      phone: address.phone,
      line1: address.line1,
      line2: address.line2,
      city: address.city,
      state: address.state,
      postalCode: address.postalCode,
      country: address.country,
    };
  }

  private generateOrderNumber(): string {
    const stamp = Date.now().toString(36).toUpperCase();
    const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
    return `ORD-${stamp}-${rand}`;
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
      shippingAddress: {
        fullName: order.shippingFullName,
        phone: order.shippingPhone,
        line1: order.shippingLine1,
        line2: order.shippingLine2,
        city: order.shippingCity,
        state: order.shippingState,
        postalCode: order.shippingPostalCode,
        country: order.shippingCountry,
      },
      billingAddress: {
        fullName: order.billingFullName,
        phone: order.billingPhone,
        line1: order.billingLine1,
        line2: order.billingLine2,
        city: order.billingCity,
        state: order.billingState,
        postalCode: order.billingPostalCode,
        country: order.billingCountry,
      },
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
}
