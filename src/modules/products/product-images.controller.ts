import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Permission } from '../../generated/prisma/client';
import { createImageUploadOptions } from '../../common/storage/image-upload.options';
import { Public } from '../auth/decorators/public.decorator';
import { Permissions } from '../auth/decorators/permissions.decorator';
import {
  ReorderProductImagesDto,
  UpdateProductImageDto,
} from './dto/update-product-image.dto';
import { ProductImagesService } from './product-images.service';

const MAX_UPLOAD_FILES = 8;
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;

const productImagesInterceptor = FilesInterceptor(
  'images',
  MAX_UPLOAD_FILES,
  createImageUploadOptions(MAX_FILE_SIZE_BYTES, MAX_UPLOAD_FILES),
);

@ApiTags('Product Images')
@Controller('products/:productId/images')
export class ProductImagesController {
  constructor(private readonly productImagesService: ProductImagesService) {}

  @Post()
  @ApiBearerAuth()
  @Permissions(Permission.PRODUCTS)
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['images'],
      properties: {
        images: {
          type: 'array',
          items: { type: 'string', format: 'binary' },
          description: 'One or more product images (max 8 per request)',
        },
      },
    },
  })
  @UseInterceptors(productImagesInterceptor)
  @ApiOperation({
    summary: 'Upload one or more product images to Supabase Storage',
  })
  upload(
    @Param('productId', ParseUUIDPipe) productId: string,
    @UploadedFiles() images: Express.Multer.File[],
  ) {
    return this.productImagesService.upload(productId, images ?? []);
  }

  @Public()
  @Get()
  @ApiOperation({ summary: 'List product images ordered by sortOrder' })
  findAll(@Param('productId', ParseUUIDPipe) productId: string) {
    return this.productImagesService.findAll(productId);
  }

  @Patch('reorder')
  @ApiBearerAuth()
  @Permissions(Permission.PRODUCTS)
  @ApiOperation({ summary: 'Update sort order for product images' })
  reorder(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() dto: ReorderProductImagesDto,
  ) {
    return this.productImagesService.reorder(productId, dto);
  }

  @Patch(':imageId/thumbnail')
  @ApiBearerAuth()
  @Permissions(Permission.PRODUCTS)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Set an image as the product thumbnail' })
  setThumbnail(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Param('imageId', ParseUUIDPipe) imageId: string,
  ) {
    return this.productImagesService.setThumbnail(productId, imageId);
  }

  @Patch(':imageId')
  @ApiBearerAuth()
  @Permissions(Permission.PRODUCTS)
  @ApiOperation({ summary: 'Update product image metadata (alt, sortOrder)' })
  update(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Param('imageId', ParseUUIDPipe) imageId: string,
    @Body() dto: UpdateProductImageDto,
  ) {
    return this.productImagesService.update(productId, imageId, dto);
  }

  @Delete(':imageId')
  @ApiBearerAuth()
  @Permissions(Permission.PRODUCTS)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Delete a product image from DB and Supabase Storage',
  })
  remove(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Param('imageId', ParseUUIDPipe) imageId: string,
  ) {
    return this.productImagesService.remove(productId, imageId);
  }
}
