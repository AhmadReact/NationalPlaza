import { Body, Controller, Get, Param, ParseUUIDPipe, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '../../generated/prisma/client';
import { Public } from '../auth/decorators/public.decorator';
import { Permissions } from '../auth/decorators/permissions.decorator';
import { ReplaceProductAttributeValuesDto } from './dto/product-attribute.dto';
import { ProductAttributesService } from './product-attributes.service';

@ApiTags('Product Attributes')
@Controller('products/:productId/attributes')
export class ProductAttributesController {
  constructor(
    private readonly productAttributesService: ProductAttributesService,
  ) {}

  @Public()
  @Get()
  @ApiOperation({
    summary: 'List selected category-filter values for a product',
  })
  findAll(@Param('productId', ParseUUIDPipe) productId: string) {
    return this.productAttributesService.findAll(productId);
  }

  @Put()
  @ApiBearerAuth()
  @Permissions(Permission.PRODUCTS)
  @ApiOperation({
    summary:
      'Replace all category-filter values for a product (Capacity, Type, Size, etc.)',
  })
  replaceAll(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() dto: ReplaceProductAttributeValuesDto,
  ) {
    return this.productAttributesService.replaceAll(productId, dto);
  }
}
