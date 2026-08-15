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
  CreateWarehouseDto,
  QueryWarehousesDto,
  UpdateWarehouseDto,
} from './dto/warehouse.dto';
import { WarehousesService } from './warehouses.service';

@ApiTags('Warehouses')
@ApiBearerAuth()
@Permissions(Permission.INVENTORY)
@Controller('warehouses')
export class WarehousesController {
  constructor(private readonly warehousesService: WarehousesService) {}

  @Get()
  @ApiOperation({
    summary: 'List warehouses',
    description:
      'Multi-warehouse ready. Use activeOnly=true for fulfillment-capable locations.',
  })
  list(@Query() query: QueryWarehousesDto) {
    return this.warehousesService.list(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a warehouse by id' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.warehousesService.findOne(id);
  }

  @Get(':id/stock')
  @ApiOperation({ summary: 'List stock held in a warehouse' })
  listStock(@Param('id', ParseUUIDPipe) id: string) {
    return this.warehousesService.listStock(id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a warehouse' })
  create(@Body() dto: CreateWarehouseDto) {
    return this.warehousesService.create(dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a warehouse' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWarehouseDto,
  ) {
    return this.warehousesService.update(id, dto);
  }

  @Post(':id/set-default')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Set warehouse as default fulfillment location',
  })
  setDefault(@Param('id', ParseUUIDPipe) id: string) {
    return this.warehousesService.setDefault(id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Soft-delete a warehouse (must be empty and not default)',
  })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.warehousesService.remove(id);
  }
}
