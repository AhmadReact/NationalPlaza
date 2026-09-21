import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  OrderStatus,
  ReviewImage,
  ReviewStatus,
} from '../../generated/prisma/client';
import { ApiResponse } from '../../common/response/api-response.helper';
import { SupabaseStorageService } from '../../common/storage/supabase-storage.service';
import { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface';
import { STAFF_ROLE_SLUGS } from '../auth/rbac/role-permissions';
import { OrderRepository } from '../orders/repositories/order.repository';
import {
  CreateCustomerReviewDto,
  CreateGuestReviewDto,
  CreateReviewReplyDto,
  HelpfulVoteResponseDto,
  QueryAdminReviewsDto,
  QueryProductReviewsDto,
  ReviewAuthorDto,
  ReviewImageResponseDto,
  ReviewReplyResponseDto,
  ReviewResponseDto,
  ReviewSort,
  UpdateReviewDto,
  UpdateReviewReplyDto,
} from './dto/review.dto';
import {
  ReviewAuthor,
  ReviewRepository,
  ReviewWithRelations,
} from './repositories/review.repository';

const MAX_IMAGES_PER_REVIEW = 5;

function splitDisplayName(fullName: string | null | undefined): {
  firstName: string;
  lastName: string;
} {
  const trimmed = fullName?.trim() ?? '';
  if (!trimmed) {
    return { firstName: 'Guest', lastName: '' };
  }
  const space = trimmed.indexOf(' ');
  if (space === -1) {
    return { firstName: trimmed, lastName: '' };
  }
  return {
    firstName: trimmed.slice(0, space),
    lastName: trimmed.slice(space + 1).trim(),
  };
}

@Injectable()
export class ReviewsService {
  constructor(
    private readonly reviewRepository: ReviewRepository,
    private readonly supabaseStorage: SupabaseStorageService,
    private readonly orderRepository: OrderRepository,
  ) {}

  async getProductSummary(productId: string) {
    await this.requireProduct(productId);
    const summary = await this.reviewRepository.getProductSummary(productId);
    return ApiResponse.success(summary, 'Review summary fetched successfully');
  }

  async listForProduct(
    productId: string,
    query: QueryProductReviewsDto = {},
    viewer?: AuthenticatedUser,
  ) {
    await this.requireProduct(productId);

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const { items, total } = await this.reviewRepository.findPaginated({
      page,
      limit,
      productId,
      rating: query.rating,
      sort: query.sort ?? ReviewSort.NEWEST,
      status: ReviewStatus.APPROVED,
      viewerUserId: viewer?.id,
    });

    return ApiResponse.paginated(
      items.map((review) => this.toReviewResponse(review, viewer?.id)),
      { page, limit, total },
      'Reviews fetched successfully',
    );
  }

  async listMine(userId: string, query: QueryProductReviewsDto = {}) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const { items, total } = await this.reviewRepository.findPaginated({
      page,
      limit,
      userId,
      rating: query.rating,
      sort: query.sort ?? ReviewSort.NEWEST,
      viewerUserId: userId,
    });

    return ApiResponse.paginated(
      items.map((review) => this.toReviewResponse(review, userId)),
      { page, limit, total },
      'Your reviews fetched successfully',
    );
  }

  async listAdmin(query: QueryAdminReviewsDto = {}) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const { items, total } = await this.reviewRepository.findPaginated({
      page,
      limit,
      productId: query.productId,
      userId: query.userId,
      status: query.status,
      rating: query.rating,
      sort: query.sort ?? ReviewSort.NEWEST,
      includeAllStatuses: true,
    });

    return ApiResponse.paginated(
      items.map((review) => this.toReviewResponse(review)),
      { page, limit, total },
      'Reviews fetched successfully',
    );
  }

  async findOne(reviewId: string, viewer?: AuthenticatedUser) {
    const review = await this.reviewRepository.findById(reviewId, viewer?.id);
    if (!review) {
      throw new NotFoundException('Review not found');
    }

    this.assertCanView(review, viewer);

    return ApiResponse.success(
      this.toReviewResponse(review, viewer?.id),
      'Review fetched successfully',
    );
  }

  async create(
    productId: string,
    user: AuthenticatedUser,
    dto: CreateCustomerReviewDto,
  ) {
    await this.requireProduct(productId);

    const order = await this.orderRepository.findByIdForUser(
      dto.orderId,
      user.id,
    );
    if (!order) {
      throw new NotFoundException('Order not found');
    }

    if (order.status !== OrderStatus.DELIVERED) {
      throw new BadRequestException(
        'You can review after the order is delivered',
      );
    }

    const onOrder = order.items.some((item) => item.productId === productId);
    if (!onOrder) {
      throw new BadRequestException('This product is not on the order');
    }

    const existing = await this.reviewRepository.findByOrderAndProduct(
      order.id,
      productId,
    );
    if (existing) {
      throw new BadRequestException(
        'You have already reviewed this product for this order',
      );
    }

    const review = await this.reviewRepository.create({
      rating: dto.rating,
      title: dto.title?.trim() || null,
      body: dto.body?.trim() || null,
      status: ReviewStatus.APPROVED,
      isVerifiedPurchase: true,
      product: { connect: { id: productId } },
      user: { connect: { id: user.id } },
      order: { connect: { id: order.id } },
    });

    return ApiResponse.created(
      this.toReviewResponse(review, user.id),
      'Review created successfully',
    );
  }

  async createGuest(orderId: string, dto: CreateGuestReviewDto) {
    const order = await this.orderRepository.findGuestById(orderId);
    const email = dto.email.trim().toLowerCase();
    if (
      !order ||
      !order.guestEmail ||
      order.guestEmail.toLowerCase() !== email
    ) {
      throw new NotFoundException('Order not found');
    }

    if (order.status !== OrderStatus.DELIVERED) {
      throw new BadRequestException(
        'You can review after the order is delivered',
      );
    }

    const onOrder = order.items.some(
      (item) => item.productId === dto.productId,
    );
    if (!onOrder) {
      throw new BadRequestException('This product is not on the order');
    }

    await this.requireProduct(dto.productId);

    const existing = await this.reviewRepository.findByOrderAndProduct(
      order.id,
      dto.productId,
    );
    if (existing) {
      throw new BadRequestException(
        'You have already reviewed this product for this order',
      );
    }

    const review = await this.reviewRepository.create({
      rating: dto.rating,
      title: dto.title?.trim() || null,
      body: dto.body?.trim() || null,
      status: ReviewStatus.APPROVED,
      isVerifiedPurchase: true,
      guestEmail: email,
      guestDisplayName: order.shippingFullName.trim() || 'Guest',
      product: { connect: { id: dto.productId } },
      order: { connect: { id: order.id } },
    });

    return ApiResponse.created(
      this.toReviewResponse(review),
      'Review created successfully',
    );
  }

  async claimGuestReviewsQuietly(userId: string, email: string): Promise<void> {
    try {
      await this.reviewRepository.claimGuestReviewsByEmail(
        userId,
        email.trim().toLowerCase(),
      );
    } catch {
      // Best-effort: never fail login/register if claim fails
    }
  }

  async update(
    reviewId: string,
    user: AuthenticatedUser,
    dto: UpdateReviewDto,
  ) {
    const review = await this.requireReview(reviewId);
    this.assertOwnerOrStaff(review.userId, user);

    if (
      dto.rating === undefined &&
      dto.title === undefined &&
      dto.body === undefined
    ) {
      throw new BadRequestException('No fields to update');
    }

    const updated = await this.reviewRepository.update(reviewId, {
      ...(dto.rating !== undefined ? { rating: dto.rating } : {}),
      ...(dto.title !== undefined ? { title: dto.title?.trim() || null } : {}),
      ...(dto.body !== undefined ? { body: dto.body?.trim() || null } : {}),
    });

    return ApiResponse.updated(
      this.toReviewResponse(updated, user.id),
      'Review updated successfully',
    );
  }

  async updateStatus(reviewId: string, status: ReviewStatus) {
    await this.requireReview(reviewId);
    const updated = await this.reviewRepository.update(reviewId, { status });
    return ApiResponse.updated(
      this.toReviewResponse(updated),
      `Review status updated to ${status}`,
    );
  }

  async remove(reviewId: string, user: AuthenticatedUser) {
    const review = await this.requireReview(reviewId);
    this.assertOwnerOrStaff(review.userId, user);

    const images = review.images ?? [];
    await this.reviewRepository.softDelete(reviewId);
    await this.supabaseStorage.deleteManyByPaths(images.map((img) => img.path));

    return ApiResponse.deleted('Review deleted successfully');
  }

  async uploadImages(
    reviewId: string,
    user: AuthenticatedUser,
    files: Express.Multer.File[],
  ) {
    const review = await this.requireReview(reviewId);
    this.assertOwnerOrStaff(review.userId, user);

    if (!files?.length) {
      throw new BadRequestException('At least one image file is required');
    }

    const currentCount = await this.reviewRepository.countImages(reviewId);
    if (currentCount + files.length > MAX_IMAGES_PER_REVIEW) {
      throw new BadRequestException(
        `A review can have at most ${MAX_IMAGES_PER_REVIEW} images`,
      );
    }

    const uploaded: { path: string; url: string }[] = [];
    const created: ReviewImage[] = [];

    try {
      let nextSort =
        await this.reviewRepository.getNextImageSortOrder(reviewId);

      for (const file of files) {
        const object = await this.supabaseStorage.uploadImage(
          file,
          `reviews/${reviewId}`,
        );
        uploaded.push(object);

        const image = await this.reviewRepository.createImage({
          url: object.url,
          path: object.path,
          sortOrder: nextSort,
          review: { connect: { id: reviewId } },
        });
        created.push(image);
        nextSort += 1;
      }

      return ApiResponse.created(
        created.map((image) => this.toImageResponse(image)),
        created.length === 1
          ? 'Review image uploaded successfully'
          : 'Review images uploaded successfully',
      );
    } catch (error) {
      await this.supabaseStorage.deleteManyByPaths(
        uploaded.map((item) => item.path),
      );
      throw error;
    }
  }

  async removeImage(
    reviewId: string,
    imageId: string,
    user: AuthenticatedUser,
  ) {
    const review = await this.requireReview(reviewId);
    this.assertOwnerOrStaff(review.userId, user);

    const image = await this.reviewRepository.findImage(reviewId, imageId);
    if (!image) {
      throw new NotFoundException('Review image not found');
    }

    await this.reviewRepository.deleteImage(imageId);
    await this.supabaseStorage.deleteByPath(image.path);

    return ApiResponse.deleted('Review image deleted successfully');
  }

  async createReply(
    reviewId: string,
    user: AuthenticatedUser,
    dto: CreateReviewReplyDto,
  ) {
    await this.requireReview(reviewId, true);

    const reply = await this.reviewRepository.createReply({
      body: dto.body.trim(),
      review: { connect: { id: reviewId } },
      user: { connect: { id: user.id } },
    });

    return ApiResponse.created(
      this.toReplyResponse(reply),
      'Reply created successfully',
    );
  }

  async updateReply(
    reviewId: string,
    replyId: string,
    user: AuthenticatedUser,
    dto: UpdateReviewReplyDto,
  ) {
    await this.requireReview(reviewId, true);
    const reply = await this.reviewRepository.findReply(reviewId, replyId);
    if (!reply) {
      throw new NotFoundException('Reply not found');
    }

    this.assertOwnerOrStaff(reply.userId, user);

    const updated = await this.reviewRepository.updateReply(replyId, {
      body: dto.body.trim(),
    });

    return ApiResponse.updated(
      this.toReplyResponse(updated),
      'Reply updated successfully',
    );
  }

  async removeReply(
    reviewId: string,
    replyId: string,
    user: AuthenticatedUser,
  ) {
    await this.requireReview(reviewId, true);
    const reply = await this.reviewRepository.findReply(reviewId, replyId);
    if (!reply) {
      throw new NotFoundException('Reply not found');
    }

    this.assertOwnerOrStaff(reply.userId, user);
    await this.reviewRepository.softDeleteReply(replyId);

    return ApiResponse.deleted('Reply deleted successfully');
  }

  async toggleHelpful(
    reviewId: string,
    user: AuthenticatedUser,
  ): Promise<ReturnType<typeof ApiResponse.success<HelpfulVoteResponseDto>>> {
    const review = await this.requireReview(reviewId, true);

    if (review.userId === user.id) {
      throw new BadRequestException(
        'You cannot mark your own review as helpful',
      );
    }

    const result = await this.reviewRepository.toggleHelpfulVote(
      reviewId,
      user.id,
    );

    return ApiResponse.success(
      {
        reviewId,
        helpful: result.helpful,
        helpfulCount: result.helpfulCount,
      },
      result.helpful ? 'Marked review as helpful' : 'Removed helpful vote',
    );
  }

  private async requireProduct(productId: string): Promise<void> {
    const exists = await this.reviewRepository.productExists(productId);
    if (!exists) {
      throw new NotFoundException('Product not found');
    }
  }

  private async requireReview(
    reviewId: string,
    approvedOnlyForPublic = false,
  ): Promise<ReviewWithRelations> {
    const review = await this.reviewRepository.findById(reviewId);
    if (!review) {
      throw new NotFoundException('Review not found');
    }
    if (approvedOnlyForPublic && review.status !== ReviewStatus.APPROVED) {
      // Staff actions still go through authenticated routes; for replies/votes
      // only allow interacting with approved reviews.
      throw new NotFoundException('Review not found');
    }
    return review;
  }

  private assertCanView(
    review: ReviewWithRelations,
    viewer?: AuthenticatedUser,
  ): void {
    if (review.status === ReviewStatus.APPROVED) {
      return;
    }

    if (!viewer) {
      throw new NotFoundException('Review not found');
    }

    if (
      review.userId === viewer.id ||
      STAFF_ROLE_SLUGS.includes(viewer.roleSlug)
    ) {
      return;
    }

    throw new NotFoundException('Review not found');
  }

  private assertOwnerOrStaff(
    ownerUserId: string | null,
    user: AuthenticatedUser,
  ): void {
    if (ownerUserId === user.id || STAFF_ROLE_SLUGS.includes(user.roleSlug)) {
      return;
    }
    throw new ForbiddenException('You can only modify your own content');
  }

  private toReviewResponse(
    review: ReviewWithRelations,
    viewerUserId?: string,
  ): ReviewResponseDto {
    const viewerHasVotedHelpful = Boolean(
      review.helpfulVotes?.some((vote) => vote.userId === viewerUserId),
    );

    return {
      id: review.id,
      productId: review.productId,
      userId: review.userId,
      orderId: review.orderId,
      rating: review.rating,
      title: review.title,
      body: review.body,
      status: review.status,
      isVerifiedPurchase: review.isVerifiedPurchase,
      helpfulCount: review.helpfulCount,
      viewerHasVotedHelpful,
      author: this.toAuthor(review),
      images: (review.images ?? []).map((image) => this.toImageResponse(image)),
      replies: (review.replies ?? []).map((reply) =>
        this.toReplyResponse(reply),
      ),
      createdAt: review.createdAt,
      updatedAt: review.updatedAt,
    };
  }

  private toAuthor(
    review: Pick<ReviewWithRelations, 'user' | 'guestDisplayName'>,
  ): ReviewAuthorDto {
    if (review.user) {
      return {
        id: review.user.id,
        firstName: review.user.firstName,
        lastName: review.user.lastName,
        avatar: review.user.avatar,
        role: review.user.role.slug,
      };
    }

    const { firstName, lastName } = splitDisplayName(review.guestDisplayName);
    return {
      id: null,
      firstName,
      lastName,
      avatar: null,
      role: 'GUEST',
    };
  }

  private toReplyAuthor(user: ReviewAuthor): ReviewAuthorDto {
    return {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      avatar: user.avatar,
      role: user.role.slug,
    };
  }

  private toImageResponse(image: ReviewImage): ReviewImageResponseDto {
    return {
      id: image.id,
      url: image.url,
      sortOrder: image.sortOrder,
      createdAt: image.createdAt,
    };
  }

  private toReplyResponse(reply: {
    id: string;
    body: string;
    userId: string;
    createdAt: Date;
    updatedAt: Date;
    user: ReviewAuthor;
  }): ReviewReplyResponseDto {
    return {
      id: reply.id,
      body: reply.body,
      author: this.toReplyAuthor(reply.user),
      isStaff: STAFF_ROLE_SLUGS.includes(reply.user.role.slug),
      createdAt: reply.createdAt,
      updatedAt: reply.updatedAt,
    };
  }
}
