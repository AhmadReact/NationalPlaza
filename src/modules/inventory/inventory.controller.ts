import {
  Body,
  Controller,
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
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Permissions } from '../auth/decorators/permissions.decorator';
import { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface';
import {
  AdjustStockDto,
  QueryLowStockDto,
  QueryStockHistoryDto,
  TransferStockDto,
  UpdateLowStockThresholdDto,
} from './dto/inventory.dto';
import { InventoryService } from './inventory.service';

@ApiTags('Inventory')
@ApiBearerAuth()
@Permissions(Permission.INVENTORY)
@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Get('low-stock/summary')
  @ApiOperation({
    summary: 'Low stock alert summary counts',
  })
  getLowStockSummary() {
    return this.inventoryService.getLowStockSummary();
  }

  @Get('low-stock')
  @ApiOperation({
    summary: 'List products at or below their low-stock threshold',
  })
  listLowStock(@Query() query: QueryLowStockDto) {
    return this.inventoryService.listLowStock(query);
  }

  @Get('history')
  @ApiOperation({ summary: 'List stock movement history (all products)' })
  listHistory(@Query() query: QueryStockHistoryDto) {
    return this.inventoryService.listHistory(query);
  }

  @Post('transfer')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Transfer stock between warehouses',
    description: 'Keeps aggregate product stock unchanged; logs TRANSFER movements on both warehouses.',
  })
  transfer(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: TransferStockDto,
  ) {
    return this.inventoryService.transfer(dto, user);
  }

  @Get(':productId/warehouses')
  @ApiOperation({
    summary: 'Stock breakdown by warehouse for a product',
  })
  listProductWarehouses(
    @Param('productId', ParseUUIDPipe) productId: string,
  ) {
    return this.inventoryService.listProductWarehouses(productId);
  }

  @Get(':productId/history')
  @ApiOperation({ summary: 'List stock history for a product' })
  listProductHistory(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Query() query: QueryStockHistoryDto,
  ) {
    return this.inventoryService.listProductHistory(productId, query);
  }

  @Get(':productId')
  @ApiOperation({
    summary: 'Get aggregate stock for a product (all warehouses)',
  })
  getStock(@Param('productId', ParseUUIDPipe) productId: string) {
    return this.inventoryService.getStock(productId);
  }

  @Post(':productId/increase')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Increase product stock in a warehouse (default if omitted)',
  })
  increase(
    @Param('productId', ParseUUIDPipe) productId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: AdjustStockDto,
  ) {
    return this.inventoryService.increase(productId, dto, user);
  }

  @Post(':productId/decrease')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Decrease product stock in a warehouse (default if omitted)',
  })
  decrease(
    @Param('productId', ParseUUIDPipe) productId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: AdjustStockDto,
  ) {
    return this.inventoryService.decrease(productId, dto, user);
  }

  @Patch(':productId/threshold')
  @ApiOperation({ summary: 'Update low-stock alert threshold' })
  updateThreshold(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() dto: UpdateLowStockThresholdDto,
  ) {
    return this.inventoryService.updateThreshold(productId, dto);
  }
}
