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
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '../../generated/prisma/client';
import { Public } from '../auth/decorators/public.decorator';
import { Permissions } from '../auth/decorators/permissions.decorator';
import { CategoryAttributesService } from './category-attributes.service';
import {
  CreateCategoryAttributeDto,
  CreateCategoryAttributeOptionDto,
  ReorderCategoryAttributeOptionsDto,
  ReorderCategoryAttributesDto,
  UpdateCategoryAttributeDto,
  UpdateCategoryAttributeOptionDto,
} from './dto/category-attribute.dto';

@ApiTags('Category Attributes')
@Controller('categories/:categoryId/attributes')
export class CategoryAttributesController {
  constructor(
    private readonly categoryAttributesService: CategoryAttributesService,
  ) {}

  @Post()
  @ApiBearerAuth()
  @Permissions(Permission.PRODUCTS)
  @ApiOperation({
    summary: 'Create a filter attribute for a category (e.g. Capacity, Type)',
  })
  create(
    @Param('categoryId', ParseUUIDPipe) categoryId: string,
    @Body() dto: CreateCategoryAttributeDto,
  ) {
    return this.categoryAttributesService.create(categoryId, dto);
  }

  @Public()
  @Get()
  @ApiOperation({
    summary:
      'List category attributes and options (used by admin product forms and storefront)',
  })
  findAll(@Param('categoryId', ParseUUIDPipe) categoryId: string) {
    return this.categoryAttributesService.findAll(categoryId);
  }

  @Patch('reorder')
  @ApiBearerAuth()
  @Permissions(Permission.PRODUCTS)
  @ApiOperation({ summary: 'Update sort order for category attributes' })
  reorder(
    @Param('categoryId', ParseUUIDPipe) categoryId: string,
    @Body() dto: ReorderCategoryAttributesDto,
  ) {
    return this.categoryAttributesService.reorder(categoryId, dto);
  }

  @Patch(':attributeId')
  @ApiBearerAuth()
  @Permissions(Permission.PRODUCTS)
  @ApiOperation({ summary: 'Update a category attribute' })
  update(
    @Param('categoryId', ParseUUIDPipe) categoryId: string,
    @Param('attributeId', ParseUUIDPipe) attributeId: string,
    @Body() dto: UpdateCategoryAttributeDto,
  ) {
    return this.categoryAttributesService.update(
      categoryId,
      attributeId,
      dto,
    );
  }

  @Delete(':attributeId')
  @ApiBearerAuth()
  @Permissions(Permission.PRODUCTS)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Delete a category attribute (also removes options and product values)',
  })
  remove(
    @Param('categoryId', ParseUUIDPipe) categoryId: string,
    @Param('attributeId', ParseUUIDPipe) attributeId: string,
  ) {
    return this.categoryAttributesService.remove(categoryId, attributeId);
  }

  @Post(':attributeId/options')
  @ApiBearerAuth()
  @Permissions(Permission.PRODUCTS)
  @ApiOperation({ summary: 'Add an option to a category attribute' })
  addOption(
    @Param('categoryId', ParseUUIDPipe) categoryId: string,
    @Param('attributeId', ParseUUIDPipe) attributeId: string,
    @Body() dto: CreateCategoryAttributeOptionDto,
  ) {
    return this.categoryAttributesService.addOption(
      categoryId,
      attributeId,
      dto,
    );
  }

  @Patch(':attributeId/options/reorder')
  @ApiBearerAuth()
  @Permissions(Permission.PRODUCTS)
  @ApiOperation({ summary: 'Update sort order for attribute options' })
  reorderOptions(
    @Param('categoryId', ParseUUIDPipe) categoryId: string,
    @Param('attributeId', ParseUUIDPipe) attributeId: string,
    @Body() dto: ReorderCategoryAttributeOptionsDto,
  ) {
    return this.categoryAttributesService.reorderOptions(
      categoryId,
      attributeId,
      dto,
    );
  }

  @Patch(':attributeId/options/:optionId')
  @ApiBearerAuth()
  @Permissions(Permission.PRODUCTS)
  @ApiOperation({ summary: 'Update an attribute option' })
  updateOption(
    @Param('categoryId', ParseUUIDPipe) categoryId: string,
    @Param('attributeId', ParseUUIDPipe) attributeId: string,
    @Param('optionId', ParseUUIDPipe) optionId: string,
    @Body() dto: UpdateCategoryAttributeOptionDto,
  ) {
    return this.categoryAttributesService.updateOption(
      categoryId,
      attributeId,
      optionId,
      dto,
    );
  }

  @Delete(':attributeId/options/:optionId')
  @ApiBearerAuth()
  @Permissions(Permission.PRODUCTS)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete an attribute option' })
  removeOption(
    @Param('categoryId', ParseUUIDPipe) categoryId: string,
    @Param('attributeId', ParseUUIDPipe) attributeId: string,
    @Param('optionId', ParseUUIDPipe) optionId: string,
  ) {
    return this.categoryAttributesService.removeOption(
      categoryId,
      attributeId,
      optionId,
    );
  }
}
