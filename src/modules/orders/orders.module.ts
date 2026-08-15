import { Module } from '@nestjs/common';
import { InvoiceService } from './invoice.service';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';
import { OrderRepository } from './repositories/order.repository';

@Module({
  controllers: [OrdersController],
  providers: [OrdersService, OrderRepository, InvoiceService],
  exports: [OrdersService, OrderRepository],
})
export class OrdersModule {}
