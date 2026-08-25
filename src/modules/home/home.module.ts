import { Module } from '@nestjs/common';
import { HomeController } from './home.controller';
import { HomeSectionsController } from './home-sections.controller';
import { HomeService } from './home.service';
import { HomeSectionRepository } from './repositories/home-section.repository';

@Module({
  controllers: [HomeController, HomeSectionsController],
  providers: [HomeService, HomeSectionRepository],
  exports: [HomeService, HomeSectionRepository],
})
export class HomeModule {}
