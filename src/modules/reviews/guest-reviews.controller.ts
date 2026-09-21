import { Body, Controller, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/decorators/public.decorator';
import { CreateGuestReviewDto } from './dto/review.dto';
import { ReviewsService } from './reviews.service';

@ApiTags('Guest Orders')
@Public()
@Controller('guest/orders')
export class GuestReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Post(':orderId/reviews')
  @ApiOperation({
    summary:
      'Create a verified-purchase review for a product on a delivered guest order',
    description:
      'No account required. `email` must match the checkout email. The order must be DELIVERED and contain `productId`. One review per product per delivered order.',
  })
  create(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: CreateGuestReviewDto,
  ) {
    return this.reviewsService.createGuest(orderId, dto);
  }
}
