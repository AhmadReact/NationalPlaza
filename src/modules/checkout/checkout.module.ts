import { Module } from '@nestjs/common';
import { CartModule } from '../cart/cart.module';
import { CouponsModule } from '../coupons/coupons.module';
import { CustomerModule } from '../customer/customer.module';
import { DeliveryModule } from '../delivery/delivery.module';
import { OrdersModule } from '../orders/orders.module';
import { CheckoutController } from './checkout.controller';
import { CheckoutService } from './checkout.service';
import { GuestCheckoutController } from './guest-checkout.controller';

@Module({
  imports: [
    CartModule,
    CustomerModule,
    DeliveryModule,
    CouponsModule,
    OrdersModule,
  ],
  controllers: [CheckoutController, GuestCheckoutController],
  providers: [CheckoutService],
  exports: [CheckoutService],
})
export class CheckoutModule {}
