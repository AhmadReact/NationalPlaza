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
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '../../generated/prisma/client';
import { Public } from '../auth/decorators/public.decorator';
import { Permissions } from '../auth/decorators/permissions.decorator';
import {
  CreateProductSpecificationDto,
  CreateProductSpecificationsBulkDto,
  ReorderProductSpecificationsDto,
  ReplaceProductSpecificationsDto,
  UpdateProductSpecificationDto,
} from './dto/product-specification.dto';
import { ProductSpecificationsService } from './product-specifications.service';

@ApiTags('Product Specifications')
@Controller('products/:productId/specifications')
export class ProductSpecificationsController {
  constructor(
    private readonly productSpecificationsService: ProductSpecificationsService,
  ) {}

  @Post()
  @ApiBearerAuth()
  @Permissions(Permission.PRODUCTS)
  @ApiOperation({ summary: 'Add a dynamic product specification (key-value)' })
  create(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() dto: CreateProductSpecificationDto,
  ) {
    return this.productSpecificationsService.create(productId, dto);
  }

  @Post('bulk')
  @ApiBearerAuth()
  @Permissions(Permission.PRODUCTS)
  @ApiOperation({ summary: 'Add multiple product specifications' })
  createMany(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() dto: CreateProductSpecificationsBulkDto,
  ) {
    return this.productSpecificationsService.createMany(productId, dto);
  }

  @Public()
  @Get()
  @ApiOperation({ summary: 'List product specifications ordered by sortOrder' })
  findAll(@Param('productId', ParseUUIDPipe) productId: string) {
    return this.productSpecificationsService.findAll(productId);
  }

  @Put()
  @ApiBearerAuth()
  @Permissions(Permission.PRODUCTS)
  @ApiOperation({
    summary:
      'Replace all product specifications (full set of dynamic key-value pairs)',
  })
  replaceAll(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() dto: ReplaceProductSpecificationsDto,
  ) {
    return this.productSpecificationsService.replaceAll(productId, dto);
  }

  @Patch('reorder')
  @ApiBearerAuth()
  @Permissions(Permission.PRODUCTS)
  @ApiOperation({ summary: 'Update sort order for product specifications' })
  reorder(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() dto: ReorderProductSpecificationsDto,
  ) {
    return this.productSpecificationsService.reorder(productId, dto);
  }

  @Patch(':specificationId')
  @ApiBearerAuth()
  @Permissions(Permission.PRODUCTS)
  @ApiOperation({ summary: 'Update a product specification' })
  update(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Param('specificationId', ParseUUIDPipe) specificationId: string,
    @Body() dto: UpdateProductSpecificationDto,
  ) {
    return this.productSpecificationsService.update(
      productId,
      specificationId,
      dto,
    );
  }

  @Delete(':specificationId')
  @ApiBearerAuth()
  @Permissions(Permission.PRODUCTS)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete a product specification' })
  remove(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Param('specificationId', ParseUUIDPipe) specificationId: string,
  ) {
    return this.productSpecificationsService.remove(
      productId,
      specificationId,
    );
  }
}
