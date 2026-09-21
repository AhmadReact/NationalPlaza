import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Permission } from '../../generated/prisma/client';
import { createImageUploadOptions } from '../../common/storage/image-upload.options';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Permissions } from '../auth/decorators/permissions.decorator';
import { Public } from '../auth/decorators/public.decorator';
import { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface';
import {
  CreateCustomerReviewDto,
  CreateReviewReplyDto,
  QueryAdminReviewsDto,
  QueryProductReviewsDto,
  UpdateReviewDto,
  UpdateReviewReplyDto,
  UpdateReviewStatusDto,
} from './dto/review.dto';
import { ReviewsService } from './reviews.service';

const MAX_UPLOAD_FILES = 5;
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;

const reviewImagesInterceptor = FilesInterceptor(
  'images',
  MAX_UPLOAD_FILES,
  createImageUploadOptions(MAX_FILE_SIZE_BYTES, MAX_UPLOAD_FILES),
);

@ApiTags('Product Reviews')
@Controller()
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Public()
  @Get('products/:productId/reviews/summary')
  @ApiOperation({
    summary: 'Get average rating and star breakdown for a product',
  })
  getSummary(@Param('productId', ParseUUIDPipe) productId: string) {
    return this.reviewsService.getProductSummary(productId);
  }

  @Public()
  @Get('products/:productId/reviews')
  @ApiOperation({
    summary: 'List approved reviews for a product',
    description:
      'Optional Bearer token enriches viewerHasVotedHelpful for the current user.',
  })
  listForProduct(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Query() query: QueryProductReviewsDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.reviewsService.listForProduct(productId, query, user);
  }

  @Post('products/:productId/reviews')
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Create a product review for a delivered order (one review per product per order)',
  })
  create(
    @Param('productId', ParseUUIDPipe) productId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateCustomerReviewDto,
  ) {
    return this.reviewsService.create(productId, user, dto);
  }

  @Get('customer/reviews')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List current user reviews' })
  listMine(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QueryProductReviewsDto,
  ) {
    return this.reviewsService.listMine(user.id, query);
  }

  @Get('reviews')
  @ApiBearerAuth()
  @Permissions(Permission.REVIEWS)
  @ApiOperation({ summary: 'List all reviews (admin moderation)' })
  listAdmin(@Query() query: QueryAdminReviewsDto) {
    return this.reviewsService.listAdmin(query);
  }

  @Public()
  @Get('reviews/:id')
  @ApiOperation({ summary: 'Get a review by id' })
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.reviewsService.findOne(id, user);
  }

  @Patch('reviews/:id')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update own review (or staff)' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateReviewDto,
  ) {
    return this.reviewsService.update(id, user, dto);
  }

  @Patch('reviews/:id/status')
  @ApiBearerAuth()
  @Permissions(Permission.REVIEWS)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Moderate review status (admin)' })
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateReviewStatusDto,
  ) {
    return this.reviewsService.updateStatus(id, dto.status);
  }

  @Delete('reviews/:id')
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Soft-delete own review (or staff)' })
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.reviewsService.remove(id, user);
  }

  @Post('reviews/:id/images')
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['images'],
      properties: {
        images: {
          type: 'array',
          items: { type: 'string', format: 'binary' },
          description: `Up to ${MAX_UPLOAD_FILES} images (max ${MAX_UPLOAD_FILES} per review total)`,
        },
      },
    },
  })
  @UseInterceptors(reviewImagesInterceptor)
  @ApiOperation({ summary: 'Upload images to a review' })
  uploadImages(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFiles() images: Express.Multer.File[],
  ) {
    return this.reviewsService.uploadImages(id, user, images ?? []);
  }

  @Delete('reviews/:id/images/:imageId')
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete a review image' })
  removeImage(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('imageId', ParseUUIDPipe) imageId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.reviewsService.removeImage(id, imageId, user);
  }

  @Post('reviews/:id/replies')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Reply to a review' })
  createReply(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateReviewReplyDto,
  ) {
    return this.reviewsService.createReply(id, user, dto);
  }

  @Patch('reviews/:id/replies/:replyId')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update own reply (or staff)' })
  updateReply(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('replyId', ParseUUIDPipe) replyId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateReviewReplyDto,
  ) {
    return this.reviewsService.updateReply(id, replyId, user, dto);
  }

  @Delete('reviews/:id/replies/:replyId')
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete own reply (or staff)' })
  removeReply(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('replyId', ParseUUIDPipe) replyId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.reviewsService.removeReply(id, replyId, user);
  }

  @Post('reviews/:id/helpful')
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Toggle helpful vote on a review' })
  toggleHelpful(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.reviewsService.toggleHelpful(id, user);
  }
}
