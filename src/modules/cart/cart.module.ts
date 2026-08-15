import { Module } from '@nestjs/common';
import { ProductsModule } from '../products/products.module';
import { CartService } from './cart.service';
import { CustomerCartController } from './customer-cart.controller';
import { GuestCartController } from './guest-cart.controller';
import { CartRepository } from './repositories/cart.repository';

@Module({
  imports: [ProductsModule],
  controllers: [GuestCartController, CustomerCartController],
  providers: [CartService, CartRepository],
  exports: [CartService],
})
export class CartModule {}
