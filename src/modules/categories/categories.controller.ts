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
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '../../generated/prisma/client';
import { Public } from '../auth/decorators/public.decorator';
import { Permissions } from '../auth/decorators/permissions.decorator';
import { CategoryAttributesService } from './category-attributes.service';
import { CategoriesService } from './categories.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { QueryCategoriesDto } from './dto/query-categories.dto';
import { QueryCategoryFiltersDto } from './dto/query-category-filters.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

@ApiTags('Categories')
@Controller('categories')
export class CategoriesController {
  constructor(
    private readonly categoriesService: CategoriesService,
    private readonly categoryAttributesService: CategoryAttributesService,
  ) {}

  @Post()
  @ApiBearerAuth()
  @Permissions(Permission.PRODUCTS)
  @ApiOperation({ summary: 'Create a category' })
  create(@Body() dto: CreateCategoryDto) {
    return this.categoriesService.create(dto);
  }

  @Public()
  @Get()
  @ApiOperation({ summary: 'List categories with pagination and search' })
  findAll(@Query() query: QueryCategoriesDto) {
    return this.categoriesService.findAll(query);
  }

  @Public()
  @Get('tree')
  @ApiOperation({ summary: 'Get active categories as a nested tree' })
  findTree() {
    return this.categoriesService.findTree();
  }

  @Public()
  @Get('slug/:slug/filters')
  @ApiOperation({
    summary:
      'Get storefront sidebar filters for a category (brand, price, availability, and category attributes)',
  })
  getFiltersBySlug(
    @Param('slug') slug: string,
    @Query() query: QueryCategoryFiltersDto,
  ) {
    return this.categoryAttributesService.getFiltersBySlug(slug, query);
  }

  @Public()
  @Get('slug/:slug')
  @ApiOperation({ summary: 'Get a category by slug' })
  findBySlug(@Param('slug') slug: string) {
    return this.categoriesService.findBySlug(slug);
  }

  @Public()
  @Get(':id/filters')
  @ApiOperation({
    summary:
      'Get storefront sidebar filters for a category by id (brand, price, availability, and category attributes)',
  })
  getFilters(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: QueryCategoryFiltersDto,
  ) {
    return this.categoryAttributesService.getFilters(id, query);
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Get a category by id' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.categoriesService.findOne(id);
  }

  @Patch(':id')
  @ApiBearerAuth()
  @Permissions(Permission.PRODUCTS)
  @ApiOperation({ summary: 'Update a category' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCategoryDto,
  ) {
    return this.categoriesService.update(id, dto);
  }

  @Delete(':id')
  @ApiBearerAuth()
  @Permissions(Permission.PRODUCTS)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Soft delete a category' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.categoriesService.remove(id);
  }

  @Post(':id/restore')
  @ApiBearerAuth()
  @Permissions(Permission.PRODUCTS)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Restore a soft-deleted category' })
  restore(@Param('id', ParseUUIDPipe) id: string) {
    return this.categoriesService.restore(id);
  }
}
