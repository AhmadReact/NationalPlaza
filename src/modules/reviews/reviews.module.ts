import { Module } from '@nestjs/common';
import { StorageModule } from '../../common/storage/storage.module';
import { OrdersModule } from '../orders/orders.module';
import { GuestReviewsController } from './guest-reviews.controller';
import { ReviewRepository } from './repositories/review.repository';
import { ReviewsController } from './reviews.controller';
import { ReviewsService } from './reviews.service';

@Module({
  imports: [StorageModule, OrdersModule],
  controllers: [ReviewsController, GuestReviewsController],
  providers: [ReviewsService, ReviewRepository],
  exports: [ReviewsService, ReviewRepository],
})
export class ReviewsModule {}
