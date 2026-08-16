import { Module } from '@nestjs/common';
import { StorageModule } from '../../common/storage/storage.module';
import { BrandsModule } from '../brands/brands.module';
import { CategoriesModule } from '../categories/categories.module';
import { ProductAttributesController } from './product-attributes.controller';
import { ProductAttributesService } from './product-attributes.service';
import { ProductImagesController } from './product-images.controller';
import { ProductImagesService } from './product-images.service';
import { ProductSpecificationsController } from './product-specifications.controller';
import { ProductSpecificationsService } from './product-specifications.service';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';
import { ProductAttributeValueRepository } from './repositories/product-attribute-value.repository';
import { ProductImageRepository } from './repositories/product-image.repository';
import { ProductSpecificationRepository } from './repositories/product-specification.repository';
import { ProductRepository } from './repositories/product.repository';

@Module({
  imports: [BrandsModule, CategoriesModule, StorageModule],
  controllers: [
    ProductsController,
    ProductImagesController,
    ProductSpecificationsController,
    ProductAttributesController,
  ],
  providers: [
    ProductsService,
    ProductImagesService,
    ProductSpecificationsService,
    ProductAttributesService,
    ProductRepository,
    ProductImageRepository,
    ProductSpecificationRepository,
    ProductAttributeValueRepository,
  ],
  exports: [
    ProductsService,
    ProductRepository,
    ProductImageRepository,
    ProductSpecificationRepository,
    ProductAttributeValueRepository,
  ],
})
export class ProductsModule {}
