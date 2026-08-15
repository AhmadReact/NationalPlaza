import { Module } from '@nestjs/common';
import { WarehouseRepository } from './repositories/warehouse.repository';
import { WarehousesController } from './warehouses.controller';
import { WarehousesService } from './warehouses.service';

@Module({
  controllers: [WarehousesController],
  providers: [WarehousesService, WarehouseRepository],
  exports: [WarehousesService, WarehouseRepository],
})
export class WarehousesModule {}
