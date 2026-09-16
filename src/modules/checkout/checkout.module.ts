import { Module } from '@nestjs/common';
import { CartModule } from '../cart/cart.module';
import { CouponsModule } from '../coupons/coupons.module';
import { CustomerModule } from '../customer/customer.module';
import { DeliveryModule } from '../delivery/delivery.module';
import { OrdersModule } from '../orders/orders.module';
import { LcsModule } from '../lcs/lcs.module';
import { WhatsAppModule } from '../whatsapp/whatsapp.module';
import { CheckoutOtpService } from './checkout-otp.service';
import { CheckoutController } from './checkout.controller';
import { CheckoutService } from './checkout.service';
import { GuestCheckoutController } from './guest-checkout.controller';
import { CheckoutOtpRepository } from './repositories/checkout-otp.repository';

@Module({
  imports: [
    CartModule,
    CustomerModule,
    DeliveryModule,
    CouponsModule,
    OrdersModule,
    WhatsAppModule,
    LcsModule,
  ],
  controllers: [CheckoutController, GuestCheckoutController],
  providers: [CheckoutService, CheckoutOtpService, CheckoutOtpRepository],
  exports: [CheckoutService],
})
export class CheckoutModule {}
