import { Module } from '@nestjs/common';
import { StorageModule } from '../../common/storage/storage.module';
import { BrandsController } from './brands.controller';
import { BrandsService } from './brands.service';
import { BrandRepository } from './repositories/brand.repository';

@Module({
  imports: [StorageModule],
  controllers: [BrandsController],
  providers: [BrandsService, BrandRepository],
  exports: [BrandsService, BrandRepository],
})
export class BrandsModule {}
