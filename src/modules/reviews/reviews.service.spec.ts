import { BadRequestException, NotFoundException } from '@nestjs/common';
import { OrderStatus, ReviewStatus } from '../../generated/prisma/client';
import { SupabaseStorageService } from '../../common/storage/supabase-storage.service';
import {
  OrderRepository,
  OrderWithItems,
} from '../orders/repositories/order.repository';
import {
  ReviewRepository,
  ReviewWithRelations,
} from './repositories/review.repository';
import { ReviewsService } from './reviews.service';

const ORDER_ID = '11111111-1111-1111-1111-111111111111';
const PRODUCT_ID = '44444444-4444-4444-4444-444444444444';
const REVIEW_ID = '55555555-5555-5555-5555-555555555555';

function makeGuestOrder(
  overrides: Partial<OrderWithItems> = {},
): OrderWithItems {
  const now = new Date('2026-09-18T10:00:00.000Z');
  return {
    id: ORDER_ID,
    orderNumber: 'ORD-M5K2N1-A9X2',
    status: OrderStatus.DELIVERED,
    userId: null,
    guestEmail: 'guest@example.com',
    guestPhone: '+15551234567',
    subtotal: 100 as unknown as OrderWithItems['subtotal'],
    discountAmount: 0 as unknown as OrderWithItems['discountAmount'],
    shippingAmount: 10 as unknown as OrderWithItems['shippingAmount'],
    taxAmount: 0 as unknown as OrderWithItems['taxAmount'],
    taxRate: 0 as unknown as OrderWithItems['taxRate'],
    total: 110 as unknown as OrderWithItems['total'],
    couponId: null,
    couponCode: null,
    deliveryMethodId: null,
    deliveryMethodName: 'Standard Delivery',
    deliveryMethodPrice: 10 as unknown as OrderWithItems['deliveryMethodPrice'],
    billingSameAsShipping: true,
    shippingFullName: 'Jane Doe',
    shippingPhone: '+15551234567',
    shippingLine1: '123 Main St',
    shippingLine2: null,
    shippingCity: 'Lahore',
    shippingState: 'Punjab',
    shippingPostalCode: '54000',
    shippingCountry: 'Pakistan',
    billingFullName: 'Jane Doe',
    billingPhone: '+15551234567',
    billingLine1: '123 Main St',
    billingLine2: null,
    billingCity: 'Lahore',
    billingState: 'Punjab',
    billingPostalCode: '54000',
    billingCountry: 'Pakistan',
    notes: null,
    courier: null,
    trackingNumber: null,
    trackingUrl: null,
    createdAt: now,
    updatedAt: now,
    items: [
      {
        id: '33333333-3333-3333-3333-333333333333',
        orderId: ORDER_ID,
        productId: PRODUCT_ID,
        productName: 'Samsung Galaxy S24',
        sku: 'SGS24',
        unitPrice:
          100 as unknown as OrderWithItems['items'][number]['unitPrice'],
        quantity: 1,
        lineTotal:
          100 as unknown as OrderWithItems['items'][number]['lineTotal'],
        createdAt: now,
      },
    ],
    ...overrides,
  };
}

function makeGuestReview(): ReviewWithRelations {
  const now = new Date('2026-09-18T12:00:00.000Z');
  return {
    id: REVIEW_ID,
    productId: PRODUCT_ID,
    userId: null,
    guestEmail: 'guest@example.com',
    guestDisplayName: 'Jane Doe',
    orderId: ORDER_ID,
    rating: 5,
    title: 'Great',
    body: 'Arrived as described',
    status: ReviewStatus.APPROVED,
    isVerifiedPurchase: true,
    helpfulCount: 0,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    user: null,
    images: [],
    replies: [],
  };
}

const USER_ID = '77777777-7777-7777-7777-777777777777';

function makeAuthUser() {
  return {
    id: USER_ID,
    email: 'jane@example.com',
    roleId: 'role-customer',
    roleSlug: 'CUSTOMER',
    permissions: [],
    isEmailVerified: true,
  };
}

function makeUserReview(): ReviewWithRelations {
  const now = new Date('2026-09-21T12:00:00.000Z');
  return {
    id: REVIEW_ID,
    productId: PRODUCT_ID,
    userId: USER_ID,
    orderId: ORDER_ID,
    guestEmail: null,
    guestDisplayName: null,
    rating: 5,
    title: 'Great',
    body: 'Arrived as described',
    status: ReviewStatus.APPROVED,
    isVerifiedPurchase: true,
    helpfulCount: 0,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    user: {
      id: USER_ID,
      firstName: 'Jane',
      lastName: 'Doe',
      avatar: null,
      role: { slug: 'CUSTOMER' },
    },
    images: [],
    replies: [],
  };
}

describe('ReviewsService.create', () => {
  let service: ReviewsService;
  let reviewRepository: jest.Mocked<
    Pick<
      ReviewRepository,
      'productExists' | 'findByOrderAndProduct' | 'create'
    >
  >;
  let orderRepository: jest.Mocked<Pick<OrderRepository, 'findByIdForUser'>>;

  beforeEach(() => {
    reviewRepository = {
      productExists: jest.fn(),
      findByOrderAndProduct: jest.fn(),
      create: jest.fn(),
    };
    orderRepository = {
      findByIdForUser: jest.fn(),
    };
    service = new ReviewsService(
      reviewRepository as unknown as ReviewRepository,
      {} as SupabaseStorageService,
      orderRepository as unknown as OrderRepository,
    );
  });

  it('creates a verified-purchase review for a delivered customer order', async () => {
    const review = makeUserReview();
    orderRepository.findByIdForUser.mockResolvedValue(
      makeGuestOrder({ userId: USER_ID, guestEmail: null }),
    );
    reviewRepository.productExists.mockResolvedValue(true);
    reviewRepository.findByOrderAndProduct.mockResolvedValue(null);
    reviewRepository.create.mockResolvedValue(review);

    const result = await service.create(PRODUCT_ID, makeAuthUser(), {
      orderId: ORDER_ID,
      rating: 5,
      title: 'Great',
      body: 'Arrived as described',
    });

    expect(orderRepository.findByIdForUser).toHaveBeenCalledWith(
      ORDER_ID,
      USER_ID,
    );
    expect(reviewRepository.create).toHaveBeenCalledWith({
      rating: 5,
      title: 'Great',
      body: 'Arrived as described',
      status: ReviewStatus.APPROVED,
      isVerifiedPurchase: true,
      product: { connect: { id: PRODUCT_ID } },
      user: { connect: { id: USER_ID } },
      order: { connect: { id: ORDER_ID } },
    });
    expect(result.data?.isVerifiedPurchase).toBe(true);
    expect(result.data?.userId).toBe(USER_ID);
    expect(result.data?.orderId).toBe(ORDER_ID);
  });

  it('404s when the order is missing or belongs to another customer', async () => {
    reviewRepository.productExists.mockResolvedValue(true);
    orderRepository.findByIdForUser.mockResolvedValue(null);

    await expect(
      service.create(PRODUCT_ID, makeAuthUser(), {
        orderId: ORDER_ID,
        rating: 5,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(reviewRepository.create).not.toHaveBeenCalled();
  });

  it('400s when the customer order is not delivered', async () => {
    reviewRepository.productExists.mockResolvedValue(true);
    orderRepository.findByIdForUser.mockResolvedValue(
      makeGuestOrder({
        userId: USER_ID,
        guestEmail: null,
        status: OrderStatus.SHIPPED,
      }),
    );

    await expect(
      service.create(PRODUCT_ID, makeAuthUser(), {
        orderId: ORDER_ID,
        rating: 5,
      }),
    ).rejects.toMatchObject({
      message: 'You can review after the order is delivered',
    });
    expect(reviewRepository.create).not.toHaveBeenCalled();
  });

  it('400s when the product is not on the customer order', async () => {
    reviewRepository.productExists.mockResolvedValue(true);
    orderRepository.findByIdForUser.mockResolvedValue(
      makeGuestOrder({ userId: USER_ID, guestEmail: null }),
    );

    await expect(
      service.create('66666666-6666-6666-6666-666666666666', makeAuthUser(), {
        orderId: ORDER_ID,
        rating: 5,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(reviewRepository.create).not.toHaveBeenCalled();
  });

  it('400s when this delivered order was already reviewed for the product', async () => {
    reviewRepository.productExists.mockResolvedValue(true);
    orderRepository.findByIdForUser.mockResolvedValue(
      makeGuestOrder({ userId: USER_ID, guestEmail: null }),
    );
    reviewRepository.findByOrderAndProduct.mockResolvedValue(makeUserReview());

    await expect(
      service.create(PRODUCT_ID, makeAuthUser(), {
        orderId: ORDER_ID,
        rating: 5,
      }),
    ).rejects.toMatchObject({
      message: 'You have already reviewed this product for this order',
    });
    expect(reviewRepository.create).not.toHaveBeenCalled();
  });
});

describe('ReviewsService.createGuest', () => {
  let service: ReviewsService;
  let reviewRepository: jest.Mocked<
    Pick<
      ReviewRepository,
      | 'productExists'
      | 'findByOrderAndProduct'
      | 'create'
      | 'claimGuestReviewsByEmail'
    >
  >;
  let orderRepository: jest.Mocked<Pick<OrderRepository, 'findGuestById'>>;

  beforeEach(() => {
    reviewRepository = {
      productExists: jest.fn(),
      findByOrderAndProduct: jest.fn(),
      create: jest.fn(),
      claimGuestReviewsByEmail: jest.fn(),
    };
    orderRepository = {
      findGuestById: jest.fn(),
    };
    service = new ReviewsService(
      reviewRepository as unknown as ReviewRepository,
      {} as SupabaseStorageService,
      orderRepository as unknown as OrderRepository,
    );
  });

  it('creates a verified-purchase review for a delivered guest order', async () => {
    const order = makeGuestOrder();
    const review = makeGuestReview();
    orderRepository.findGuestById.mockResolvedValue(order);
    reviewRepository.productExists.mockResolvedValue(true);
    reviewRepository.findByOrderAndProduct.mockResolvedValue(null);
    reviewRepository.create.mockResolvedValue(review);

    const result = await service.createGuest(ORDER_ID, {
      email: 'Guest@example.com',
      productId: PRODUCT_ID,
      rating: 5,
      title: 'Great',
      body: 'Arrived as described',
    });

    expect(reviewRepository.create).toHaveBeenCalledWith({
      rating: 5,
      title: 'Great',
      body: 'Arrived as described',
      status: ReviewStatus.APPROVED,
      isVerifiedPurchase: true,
      guestEmail: 'guest@example.com',
      guestDisplayName: 'Jane Doe',
      product: { connect: { id: PRODUCT_ID } },
      order: { connect: { id: ORDER_ID } },
    });
    expect(result.success).toBe(true);
    expect(result.data?.isVerifiedPurchase).toBe(true);
    expect(result.data?.userId).toBeNull();
    expect(result.data?.author).toEqual({
      id: null,
      firstName: 'Jane',
      lastName: 'Doe',
      avatar: null,
      role: 'GUEST',
    });
  });

  it('404s when the order is missing or the email does not match', async () => {
    orderRepository.findGuestById.mockResolvedValue(makeGuestOrder());

    await expect(
      service.createGuest(ORDER_ID, {
        email: 'other@example.com',
        productId: PRODUCT_ID,
        rating: 5,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(reviewRepository.create).not.toHaveBeenCalled();
  });

  it('404s when the id belongs to a logged-in customer order', async () => {
    orderRepository.findGuestById.mockResolvedValue(null);

    await expect(
      service.createGuest(ORDER_ID, {
        email: 'guest@example.com',
        productId: PRODUCT_ID,
        rating: 5,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('400s when the order is not delivered', async () => {
    orderRepository.findGuestById.mockResolvedValue(
      makeGuestOrder({ status: OrderStatus.SHIPPED }),
    );

    await expect(
      service.createGuest(ORDER_ID, {
        email: 'guest@example.com',
        productId: PRODUCT_ID,
        rating: 5,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('400s when the product is not on the order', async () => {
    orderRepository.findGuestById.mockResolvedValue(makeGuestOrder());

    await expect(
      service.createGuest(ORDER_ID, {
        email: 'guest@example.com',
        productId: '66666666-6666-6666-6666-666666666666',
        rating: 5,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('400s when this delivered order was already reviewed for the product', async () => {
    orderRepository.findGuestById.mockResolvedValue(makeGuestOrder());
    reviewRepository.productExists.mockResolvedValue(true);
    reviewRepository.findByOrderAndProduct.mockResolvedValue(makeGuestReview());

    await expect(
      service.createGuest(ORDER_ID, {
        email: 'guest@example.com',
        productId: PRODUCT_ID,
        rating: 5,
      }),
    ).rejects.toMatchObject({
      message: 'You have already reviewed this product for this order',
    });
    expect(reviewRepository.create).not.toHaveBeenCalled();
  });
});
