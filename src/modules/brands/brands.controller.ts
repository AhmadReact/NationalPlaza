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
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Role } from '../../generated/prisma/client';
import { createImageUploadOptions } from '../../common/storage/image-upload.options';
import { Public } from '../auth/decorators/public.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { BrandsService } from './brands.service';
import { CreateBrandDto } from './dto/create-brand.dto';
import { QueryBrandsDto } from './dto/query-brands.dto';
import { UpdateBrandDto } from './dto/update-brand.dto';

const brandLogoInterceptor = FileInterceptor(
  'logo',
  createImageUploadOptions(5 * 1024 * 1024),
);

@ApiTags('Brands')
@Controller('brands')
export class BrandsController {
  constructor(private readonly brandsService: BrandsService) {}

  @Post()
  @ApiBearerAuth()
  @Roles(Role.ADMIN, Role.MANAGER, Role.SALES)
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['name'],
      properties: {
        name: { type: 'string', example: 'Nike' },
        slug: { type: 'string', example: 'nike' },
        description: { type: 'string', example: 'Just Do It.' },
        status: {
          type: 'string',
          enum: ['ACTIVE', 'INACTIVE'],
          example: 'ACTIVE',
        },
        logo: { type: 'string', format: 'binary' },
      },
    },
  })
  @UseInterceptors(brandLogoInterceptor)
  @ApiOperation({ summary: 'Create a brand (optional logo upload)' })
  create(
    @Body() dto: CreateBrandDto,
    @UploadedFile() logo?: Express.Multer.File,
  ) {
    return this.brandsService.create(dto, logo);
  }

  @Public()
  @Get()
  @ApiOperation({ summary: 'List brands with pagination and search' })
  findAll(@Query() query: QueryBrandsDto) {
    return this.brandsService.findAll(query);
  }

  @Public()
  @Get('slug/:slug')
  @ApiOperation({ summary: 'Get a brand by slug' })
  findBySlug(@Param('slug') slug: string) {
    return this.brandsService.findBySlug(slug);
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Get a brand by id' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.brandsService.findOne(id);
  }

  @Patch(':id')
  @ApiBearerAuth()
  @Roles(Role.ADMIN, Role.MANAGER, Role.SALES)
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        name: { type: 'string', example: 'Nike' },
        slug: { type: 'string', example: 'nike' },
        description: { type: 'string', example: 'Just Do It.', nullable: true },
        status: {
          type: 'string',
          enum: ['ACTIVE', 'INACTIVE'],
        },
        removeLogo: { type: 'boolean', example: false },
        logo: { type: 'string', format: 'binary' },
      },
    },
  })
  @UseInterceptors(brandLogoInterceptor)
  @ApiOperation({ summary: 'Update a brand (optional logo upload)' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBrandDto,
    @UploadedFile() logo?: Express.Multer.File,
  ) {
    return this.brandsService.update(id, dto, logo);
  }

  @Delete(':id')
  @ApiBearerAuth()
  @Roles(Role.ADMIN, Role.MANAGER, Role.SALES)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Soft delete a brand' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.brandsService.remove(id);
  }

  @Post(':id/restore')
  @ApiBearerAuth()
  @Roles(Role.ADMIN, Role.MANAGER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Restore a soft-deleted brand' })
  restore(@Param('id', ParseUUIDPipe) id: string) {
    return this.brandsService.restore(id);
  }
}
