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
import { Permissions } from '../auth/decorators/permissions.decorator';
import {
  CreateHomeSectionDto,
  QueryAdminHomeSectionsDto,
  ReorderHomeSectionsDto,
  UpdateHomeSectionDto,
} from './dto/home.dto';
import { HomeService } from './home.service';

@ApiTags('Home')
@ApiBearerAuth()
@Permissions(Permission.PRODUCTS)
@Controller('home/sections')
export class HomeSectionsController {
  constructor(private readonly homeService: HomeService) {}

  @Get()
  @ApiOperation({ summary: 'List homepage product sections (admin)' })
  listAdmin(@Query() query: QueryAdminHomeSectionsDto) {
    return this.homeService.listAdmin(query);
  }

  @Patch('reorder')
  @ApiOperation({ summary: 'Update sort order for homepage sections' })
  reorder(@Body() dto: ReorderHomeSectionsDto) {
    return this.homeService.reorder(dto);
  }

  @Post()
  @ApiOperation({ summary: 'Create a homepage product section' })
  create(@Body() dto: CreateHomeSectionDto) {
    return this.homeService.create(dto);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a homepage section by id (admin)' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.homeService.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a homepage section' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateHomeSectionDto,
  ) {
    return this.homeService.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete a homepage section' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.homeService.remove(id);
  }
}
