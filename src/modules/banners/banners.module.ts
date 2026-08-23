import { Module } from '@nestjs/common';
import { StorageModule } from '../../common/storage/storage.module';
import { BannersController } from './banners.controller';
import { BannersService } from './banners.service';
import { BannerRepository } from './repositories/banner.repository';

@Module({
  imports: [StorageModule],
  controllers: [BannersController],
  providers: [BannersService, BannerRepository],
  exports: [BannersService, BannerRepository],
})
export class BannersModule {}
