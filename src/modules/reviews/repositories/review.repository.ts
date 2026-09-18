import { Injectable } from '@nestjs/common';
import {
  OrderStatus,
  Prisma,
  ProductReview,
  ReviewHelpfulVote,
  ReviewImage,
  ReviewReply,
  ReviewStatus,
} from '../../../generated/prisma/client';
import { BaseRepository } from '../../../common/repositories/base.repository';
import { PrismaService } from '../../../prisma/prisma.service';

export type ReviewAuthor = {
  id: string;
  firstName: string;
  lastName: string;
  avatar: string | null;
  role: { slug: string };
};

export type ReviewWithRelations = ProductReview & {
  user: ReviewAuthor | null;
  images: ReviewImage[];
  replies: Array<
    ReviewReply & {
      user: ReviewAuthor;
    }
  >;
  helpfulVotes?: Array<Pick<ReviewHelpfulVote, 'userId'>>;
};

const authorSelect = {
  id: true,
  firstName: true,
  lastName: true,
  avatar: true,
  role: { select: { slug: true } },
} satisfies Prisma.UserSelect;

const reviewInclude = (viewerUserId?: string) =>
  ({
    user: { select: authorSelect },
    images: {
      orderBy: [{ sortOrder: 'asc' as const }, { createdAt: 'asc' as const }],
    },
    replies: {
      where: { deletedAt: null },
      orderBy: { createdAt: 'asc' as const },
      include: {
        user: { select: authorSelect },
      },
    },
    ...(viewerUserId
      ? {
          helpfulVotes: {
            where: { userId: viewerUserId },
            select: { userId: true },
            take: 1,
          },
        }
      : {}),
  }) satisfies Prisma.ProductReviewInclude;

const notDeleted: Prisma.ProductReviewWhereInput = { deletedAt: null };

@Injectable()
export class ReviewRepository extends BaseRepository<
  ProductReview,
  Prisma.ProductReviewCreateInput,
  Prisma.ProductReviewUpdateInput
> {
  constructor(private readonly prisma: PrismaService) {
    super(ReviewRepository.name);
  }

  findById(
    id: string,
    viewerUserId?: string,
  ): Promise<ReviewWithRelations | null> {
    return this.prisma.productReview.findFirst({
      where: { id, ...notDeleted },
      include: reviewInclude(viewerUserId),
    });
  }

  findByIdIncludingDeleted(id: string): Promise<ProductReview | null> {
    return this.prisma.productReview.findUnique({ where: { id } });
  }

  findByProductAndUser(
    productId: string,
    userId: string,
  ): Promise<ProductReview | null> {
    return this.prisma.productReview.findFirst({
      where: { productId, userId, ...notDeleted },
    });
  }

  findByProductAndGuestIdentity(
    productId: string,
    email: string,
  ): Promise<ProductReview | null> {
    return this.prisma.productReview.findFirst({
      where: {
        productId,
        ...notDeleted,
        OR: [
          { guestEmail: { equals: email, mode: 'insensitive' } },
          { user: { email: { equals: email, mode: 'insensitive' } } },
        ],
      },
    });
  }

  async claimGuestReviewsByEmail(
    userId: string,
    email: string,
  ): Promise<number> {
    const guests = await this.prisma.productReview.findMany({
      where: {
        userId: null,
        guestEmail: { equals: email, mode: 'insensitive' },
        ...notDeleted,
      },
      select: { id: true, productId: true },
    });
    if (guests.length === 0) {
      return 0;
    }

    const productIds = guests.map((review) => review.productId);
    const existing = await this.prisma.productReview.findMany({
      where: {
        userId,
        productId: { in: productIds },
        ...notDeleted,
      },
      select: { productId: true },
    });
    const ownedProductIds = new Set(existing.map((review) => review.productId));
    const toClaim = guests.filter(
      (review) => !ownedProductIds.has(review.productId),
    );
    const toDrop = guests.filter((review) =>
      ownedProductIds.has(review.productId),
    );

    const operations: Prisma.PrismaPromise<unknown>[] = [];
    if (toClaim.length > 0) {
      operations.push(
        this.prisma.productReview.updateMany({
          where: { id: { in: toClaim.map((review) => review.id) } },
          data: { userId },
        }),
      );
    }
    if (toDrop.length > 0) {
      operations.push(
        this.prisma.productReview.updateMany({
          where: { id: { in: toDrop.map((review) => review.id) } },
          data: { deletedAt: new Date() },
        }),
      );
    }

    if (operations.length > 0) {
      await this.prisma.$transaction(operations);
    }

    return toClaim.length;
  }

  findMany(
    params?: Prisma.ProductReviewFindManyArgs,
  ): Promise<ProductReview[]> {
    return this.prisma.productReview.findMany(params);
  }

  async findPaginated(params: {
    page: number;
    limit: number;
    productId?: string;
    userId?: string;
    status?: ReviewStatus;
    rating?: number;
    sort?: 'newest' | 'helpful' | 'rating_high' | 'rating_low';
    viewerUserId?: string;
    includeHiddenForUserId?: string;
    includeAllStatuses?: boolean;
  }): Promise<{ items: ReviewWithRelations[]; total: number }> {
    const {
      page,
      limit,
      productId,
      userId,
      status,
      rating,
      sort = 'newest',
      viewerUserId,
      includeHiddenForUserId,
      includeAllStatuses = false,
    } = params;

    const where: Prisma.ProductReviewWhereInput = {
      ...notDeleted,
      ...(productId ? { productId } : {}),
      ...(userId ? { userId } : {}),
      ...(rating ? { rating } : {}),
    };

    if (status) {
      where.status = status;
    } else if (includeHiddenForUserId) {
      where.OR = [
        { status: ReviewStatus.APPROVED },
        { userId: includeHiddenForUserId },
      ];
    } else if (!includeAllStatuses && !userId) {
      where.status = ReviewStatus.APPROVED;
    }

    const orderBy: Prisma.ProductReviewOrderByWithRelationInput[] =
      sort === 'helpful'
        ? [{ helpfulCount: 'desc' }, { createdAt: 'desc' }]
        : sort === 'rating_high'
          ? [{ rating: 'desc' }, { createdAt: 'desc' }]
          : sort === 'rating_low'
            ? [{ rating: 'asc' }, { createdAt: 'desc' }]
            : [{ createdAt: 'desc' }];

    const [items, total] = await this.prisma.$transaction([
      this.prisma.productReview.findMany({
        where,
        include: reviewInclude(viewerUserId),
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.productReview.count({ where }),
    ]);

    return { items: items, total };
  }

  create(data: Prisma.ProductReviewCreateInput): Promise<ReviewWithRelations> {
    return this.prisma.productReview.create({
      data,
      include: reviewInclude(),
    });
  }

  update(
    id: string,
    data: Prisma.ProductReviewUpdateInput,
  ): Promise<ReviewWithRelations> {
    return this.prisma.productReview.update({
      where: { id },
      data,
      include: reviewInclude(),
    });
  }

  async softDelete(id: string): Promise<ProductReview> {
    return this.prisma.productReview.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  delete(id: string): Promise<ProductReview> {
    return this.softDelete(id);
  }

  count(params?: Prisma.ProductReviewCountArgs): Promise<number> {
    return this.prisma.productReview.count(params);
  }

  async getProductSummary(productId: string): Promise<{
    averageRating: number;
    totalReviews: number;
    ratingCounts: Record<1 | 2 | 3 | 4 | 5, number>;
  }> {
    const groups = await this.prisma.productReview.groupBy({
      by: ['rating'],
      where: {
        productId,
        status: ReviewStatus.APPROVED,
        ...notDeleted,
      },
      _count: { rating: true },
    });

    const ratingCounts: Record<1 | 2 | 3 | 4 | 5, number> = {
      1: 0,
      2: 0,
      3: 0,
      4: 0,
      5: 0,
    };

    let totalReviews = 0;
    let ratingSum = 0;

    for (const group of groups) {
      const rating = group.rating as 1 | 2 | 3 | 4 | 5;
      const count = group._count.rating;
      if (rating >= 1 && rating <= 5) {
        ratingCounts[rating] = count;
        totalReviews += count;
        ratingSum += rating * count;
      }
    }

    return {
      averageRating:
        totalReviews > 0 ? Math.round((ratingSum / totalReviews) * 10) / 10 : 0,
      totalReviews,
      ratingCounts,
    };
  }

  hasPurchasedProduct(userId: string, productId: string): Promise<boolean> {
    return this.prisma.orderItem
      .count({
        where: {
          productId,
          order: {
            userId,
            status: OrderStatus.DELIVERED,
          },
        },
      })
      .then((count) => count > 0);
  }

  productExists(productId: string): Promise<boolean> {
    return this.prisma.product
      .count({ where: { id: productId, deletedAt: null } })
      .then((count) => count > 0);
  }

  createImage(data: Prisma.ReviewImageCreateInput): Promise<ReviewImage> {
    return this.prisma.reviewImage.create({ data });
  }

  findImage(reviewId: string, imageId: string): Promise<ReviewImage | null> {
    return this.prisma.reviewImage.findFirst({
      where: { id: imageId, reviewId },
    });
  }

  deleteImage(imageId: string): Promise<ReviewImage> {
    return this.prisma.reviewImage.delete({ where: { id: imageId } });
  }

  countImages(reviewId: string): Promise<number> {
    return this.prisma.reviewImage.count({ where: { reviewId } });
  }

  getNextImageSortOrder(reviewId: string): Promise<number> {
    return this.prisma.reviewImage
      .aggregate({
        where: { reviewId },
        _max: { sortOrder: true },
      })
      .then((result) => (result._max.sortOrder ?? -1) + 1);
  }

  createReply(
    data: Prisma.ReviewReplyCreateInput,
  ): Promise<ReviewReply & { user: ReviewAuthor }> {
    return this.prisma.reviewReply.create({
      data,
      include: { user: { select: authorSelect } },
    });
  }

  findReply(
    reviewId: string,
    replyId: string,
  ): Promise<(ReviewReply & { user: ReviewAuthor }) | null> {
    return this.prisma.reviewReply.findFirst({
      where: { id: replyId, reviewId, deletedAt: null },
      include: { user: { select: authorSelect } },
    });
  }

  updateReply(
    replyId: string,
    data: Prisma.ReviewReplyUpdateInput,
  ): Promise<ReviewReply & { user: ReviewAuthor }> {
    return this.prisma.reviewReply.update({
      where: { id: replyId },
      data,
      include: { user: { select: authorSelect } },
    });
  }

  softDeleteReply(replyId: string): Promise<ReviewReply> {
    return this.prisma.reviewReply.update({
      where: { id: replyId },
      data: { deletedAt: new Date() },
    });
  }

  async toggleHelpfulVote(
    reviewId: string,
    userId: string,
  ): Promise<{ helpful: boolean; helpfulCount: number }> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.reviewHelpfulVote.findUnique({
        where: {
          reviewId_userId: { reviewId, userId },
        },
      });

      if (existing) {
        await tx.reviewHelpfulVote.delete({ where: { id: existing.id } });
        const updated = await tx.productReview.update({
          where: { id: reviewId },
          data: { helpfulCount: { decrement: 1 } },
          select: { helpfulCount: true },
        });
        return {
          helpful: false,
          helpfulCount: Math.max(0, updated.helpfulCount),
        };
      }

      await tx.reviewHelpfulVote.create({
        data: { reviewId, userId },
      });
      const updated = await tx.productReview.update({
        where: { id: reviewId },
        data: { helpfulCount: { increment: 1 } },
        select: { helpfulCount: true },
      });
      return { helpful: true, helpfulCount: updated.helpfulCount };
    });
  }
}
