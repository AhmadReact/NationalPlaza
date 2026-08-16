import { Module } from '@nestjs/common';
import { CategoriesController } from './categories.controller';
import { CategoriesService } from './categories.service';
import { CategoryAttributesController } from './category-attributes.controller';
import { CategoryAttributesService } from './category-attributes.service';
import { CategoryAttributeRepository } from './repositories/category-attribute.repository';
import { CategoryRepository } from './repositories/category.repository';

@Module({
  controllers: [CategoriesController, CategoryAttributesController],
  providers: [
    CategoriesService,
    CategoryAttributesService,
    CategoryRepository,
    CategoryAttributeRepository,
  ],
  exports: [
    CategoriesService,
    CategoryRepository,
    CategoryAttributeRepository,
  ],
})
export class CategoriesModule {}
