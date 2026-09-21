import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { ReviewStatus } from '../../../generated/prisma/client';

export class CreateReviewDto {
  @ApiProperty({ example: 5, minimum: 1, maximum: 5 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  @ApiPropertyOptional({ example: 'Great laptop' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  title?: string;

  @ApiPropertyOptional({
    example: 'Battery life is excellent and the screen is sharp.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  body?: string;
}

export class UpdateReviewDto extends PartialType(CreateReviewDto) {}

export class CreateCustomerReviewDto extends CreateReviewDto {
  @ApiProperty({
    description:
      'Delivered order id this review is for. One review per product per delivered order.',
  })
  @IsUUID()
  orderId!: string;
}

export class CreateGuestReviewDto extends CreateReviewDto {
  @ApiProperty({
    example: 'guest@example.com',
    description: 'Checkout email on the guest order',
  })
  @IsEmail()
  @MaxLength(255)
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  email!: string;

  @ApiProperty({ description: 'Product id from a line on the delivered order' })
  @IsUUID()
  productId!: string;
}

export class CreateReviewReplyDto {
  @ApiProperty({ example: 'Thanks for your feedback!' })
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  body!: string;
}

export class UpdateReviewReplyDto {
  @ApiProperty({ example: 'Updated reply text' })
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  body!: string;
}

export class UpdateReviewStatusDto {
  @ApiProperty({ enum: ReviewStatus })
  @IsEnum(ReviewStatus)
  status!: ReviewStatus;
}

export enum ReviewSort {
  NEWEST = 'newest',
  HELPFUL = 'helpful',
  RATING_HIGH = 'rating_high',
  RATING_LOW = 'rating_low',
}

export class QueryProductReviewsDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @ApiPropertyOptional({ minimum: 1, maximum: 5 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  rating?: number;

  @ApiPropertyOptional({ enum: ReviewSort, default: ReviewSort.NEWEST })
  @IsOptional()
  @IsEnum(ReviewSort)
  sort?: ReviewSort = ReviewSort.NEWEST;
}

export class QueryAdminReviewsDto extends QueryProductReviewsDto {
  @ApiPropertyOptional({ enum: ReviewStatus })
  @IsOptional()
  @IsEnum(ReviewStatus)
  status?: ReviewStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  productId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  userId?: string;
}

export class ReviewAuthorDto {
  @ApiPropertyOptional({
    nullable: true,
    description:
      'Null for guest reviews that have not been claimed by an account',
  })
  id!: string | null;

  @ApiProperty()
  firstName!: string;

  @ApiProperty()
  lastName!: string;

  @ApiPropertyOptional({ nullable: true })
  avatar!: string | null;

  @ApiProperty({
    example: 'CUSTOMER',
    description:
      'Role slug. Guest reviews that are not linked to an account use GUEST.',
  })
  role!: string;
}

export class ReviewImageResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  url!: string;

  @ApiProperty()
  sortOrder!: number;

  @ApiProperty()
  createdAt!: Date;
}

export class ReviewReplyResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  body!: string;

  @ApiProperty({ type: ReviewAuthorDto })
  author!: ReviewAuthorDto;

  @ApiProperty({
    description: 'True when reply author is ADMIN or MANAGER',
  })
  isStaff!: boolean;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export class ReviewResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  productId!: string;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Null until a guest review is claimed by a matching account',
  })
  userId!: string | null;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Delivered order this review belongs to',
  })
  orderId!: string | null;

  @ApiProperty({ minimum: 1, maximum: 5 })
  rating!: number;

  @ApiPropertyOptional({ nullable: true })
  title!: string | null;

  @ApiPropertyOptional({ nullable: true })
  body!: string | null;

  @ApiProperty({ enum: ReviewStatus })
  status!: ReviewStatus;

  @ApiProperty()
  isVerifiedPurchase!: boolean;

  @ApiProperty()
  helpfulCount!: number;

  @ApiProperty({
    description: 'Whether the current viewer marked this review helpful',
  })
  viewerHasVotedHelpful!: boolean;

  @ApiProperty({ type: ReviewAuthorDto })
  author!: ReviewAuthorDto;

  @ApiProperty({ type: [ReviewImageResponseDto] })
  images!: ReviewImageResponseDto[];

  @ApiProperty({ type: [ReviewReplyResponseDto] })
  replies!: ReviewReplyResponseDto[];

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export class ReviewSummaryDto {
  @ApiProperty({ example: 4.5 })
  averageRating!: number;

  @ApiProperty({ example: 128 })
  totalReviews!: number;

  @ApiProperty({
    example: { 1: 2, 2: 5, 3: 10, 4: 40, 5: 71 },
  })
  ratingCounts!: Record<1 | 2 | 3 | 4 | 5, number>;
}

export class HelpfulVoteResponseDto {
  @ApiProperty()
  reviewId!: string;

  @ApiProperty()
  helpful!: boolean;

  @ApiProperty()
  helpfulCount!: number;
}
