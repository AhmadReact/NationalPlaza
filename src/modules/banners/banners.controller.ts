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
import { Permission } from '../../generated/prisma/client';
import { createImageUploadOptions } from '../../common/storage/image-upload.options';
import { Public } from '../auth/decorators/public.decorator';
import { Permissions } from '../auth/decorators/permissions.decorator';
import { BannersService } from './banners.service';
import {
  CreateBannerDto,
  QueryAdminBannersDto,
  QueryBannersDto,
  ReorderBannersDto,
  UpdateBannerDto,
} from './dto/banner.dto';

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;

const bannerImageInterceptor = FileInterceptor(
  'image',
  createImageUploadOptions(MAX_FILE_SIZE_BYTES),
);

@ApiTags('Banners')
@Controller('banners')
export class BannersController {
  constructor(private readonly bannersService: BannersService) {}

  @Public()
  @Get()
  @ApiOperation({
    summary: 'List live storefront banners',
    description:
      'Returns active, in-schedule banners for a placement. For CATEGORY pass categoryId; for PRODUCT pass productId.',
  })
  listPublic(@Query() query: QueryBannersDto) {
    return this.bannersService.listPublic(query);
  }

  @Get('admin')
  @ApiBearerAuth()
  @Permissions(Permission.PRODUCTS)
  @ApiOperation({ summary: 'List all banners (admin)' })
  listAdmin(@Query() query: QueryAdminBannersDto) {
    return this.bannersService.listAdmin(query);
  }

  @Patch('reorder')
  @ApiBearerAuth()
  @Permissions(Permission.PRODUCTS)
  @ApiOperation({ summary: 'Update sort order for banners' })
  reorder(@Body() dto: ReorderBannersDto) {
    return this.bannersService.reorder(dto);
  }

  @Get(':id')
  @ApiBearerAuth()
  @Permissions(Permission.PRODUCTS)
  @ApiOperation({ summary: 'Get a banner by id (admin)' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.bannersService.findOne(id);
  }

  @Post()
  @ApiBearerAuth()
  @Permissions(Permission.PRODUCTS)
  @ApiOperation({
    summary: 'Create a banner',
    description:
      'Creates metadata only. Upload the desktop image with POST /banners/:id/image before it can appear on the storefront.',
  })
  create(@Body() dto: CreateBannerDto) {
    return this.bannersService.create(dto);
  }

  @Post(':id/image')
  @ApiBearerAuth()
  @Permissions(Permission.PRODUCTS)
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['image'],
      properties: {
        image: {
          type: 'string',
          format: 'binary',
          description: 'Desktop / default banner image (jpeg, png, webp, gif, svg)',
        },
      },
    },
  })
  @UseInterceptors(bannerImageInterceptor)
  @ApiOperation({ summary: 'Upload or replace the desktop banner image' })
  uploadImage(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() image: Express.Multer.File,
  ) {
    return this.bannersService.uploadImage(id, image, 'desktop');
  }

  @Post(':id/image/mobile')
  @ApiBearerAuth()
  @Permissions(Permission.PRODUCTS)
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['image'],
      properties: {
        image: {
          type: 'string',
          format: 'binary',
          description: 'Mobile banner image (jpeg, png, webp, gif, svg)',
        },
      },
    },
  })
  @UseInterceptors(bannerImageInterceptor)
  @ApiOperation({ summary: 'Upload or replace the optional mobile banner image' })
  uploadMobileImage(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() image: Express.Multer.File,
  ) {
    return this.bannersService.uploadImage(id, image, 'mobile');
  }

  @Delete(':id/image/mobile')
  @ApiBearerAuth()
  @Permissions(Permission.PRODUCTS)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remove the mobile banner image' })
  removeMobileImage(@Param('id', ParseUUIDPipe) id: string) {
    return this.bannersService.removeMobileImage(id);
  }

  @Patch(':id')
  @ApiBearerAuth()
  @Permissions(Permission.PRODUCTS)
  @ApiOperation({ summary: 'Update a banner' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBannerDto,
  ) {
    return this.bannersService.update(id, dto);
  }

  @Delete(':id')
  @ApiBearerAuth()
  @Permissions(Permission.PRODUCTS)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete a banner and its stored images' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.bannersService.remove(id);
  }
}
