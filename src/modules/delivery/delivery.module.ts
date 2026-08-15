import { Module } from '@nestjs/common';
import { DeliveryController } from './delivery.controller';
import { DeliveryService } from './delivery.service';
import { DeliveryMethodRepository } from './repositories/delivery-method.repository';

@Module({
  controllers: [DeliveryController],
  providers: [DeliveryService, DeliveryMethodRepository],
  exports: [DeliveryService, DeliveryMethodRepository],
})
export class DeliveryModule {}
