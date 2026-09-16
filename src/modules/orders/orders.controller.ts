import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  StreamableFile,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import { Permission } from '../../generated/prisma/client';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Permissions } from '../auth/decorators/permissions.decorator';
import { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface';
import { QueryOrdersDto, UpdateOrderStatusDto } from './dto/query-orders.dto';
import { OrdersService } from './orders.service';

@ApiTags('Orders')
@Controller()
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get('orders/statuses')
  @ApiBearerAuth()
  @Permissions(Permission.ORDERS)
  @ApiOperation({
    summary: 'List order statuses and allowed transitions',
  })
  listStatuses() {
    return this.ordersService.listStatuses();
  }

  @Get('customer/orders')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List current customer orders' })
  findMyOrders(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QueryOrdersDto,
  ) {
    return this.ordersService.findMyOrders(user.id, query);
  }

  @Get('customer/orders/:id')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get a customer order by id' })
  findMyOrder(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.ordersService.findMyOrder(user.id, id);
  }

  @Get('customer/orders/:id/invoice')
  @ApiBearerAuth()
  @Header('Content-Type', 'application/pdf')
  @ApiProduces('application/pdf')
  @ApiOkResponse({
    description: 'PDF invoice for the order',
    schema: { type: 'string', format: 'binary' },
  })
  @ApiOperation({ summary: 'Download PDF invoice for own order' })
  getMyInvoice(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StreamableFile> {
    return this.ordersService.getMyInvoice(user.id, id);
  }

  @Post('customer/orders/:id/cancel')
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Cancel own order (PENDING or CONFIRMED only)',
  })
  cancelMyOrder(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.ordersService.cancelMyOrder(user.id, id);
  }

  @Get('orders')
  @ApiBearerAuth()
  @Permissions(Permission.ORDERS)
  @ApiOperation({ summary: 'List all orders (admin)' })
  findAll(@Query() query: QueryOrdersDto) {
    return this.ordersService.findAll(query);
  }

  @Get('orders/:id')
  @ApiBearerAuth()
  @Permissions(Permission.ORDERS)
  @ApiOperation({ summary: 'Get an order by id (admin)' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.ordersService.findOne(id);
  }

  @Get('orders/:id/invoice')
  @ApiBearerAuth()
  @Permissions(Permission.ORDERS)
  @Header('Content-Type', 'application/pdf')
  @ApiProduces('application/pdf')
  @ApiOkResponse({
    description: 'PDF invoice for the order',
    schema: { type: 'string', format: 'binary' },
  })
  @ApiOperation({ summary: 'Download PDF invoice for an order (admin)' })
  getInvoice(@Param('id', ParseUUIDPipe) id: string): Promise<StreamableFile> {
    return this.ordersService.getInvoice(id);
  }

  @Patch('orders/:id/status')
  @ApiBearerAuth()
  @Permissions(Permission.ORDERS)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Update order status (admin)',
    description:
      'Lifecycle: PENDING → CONFIRMED → SHIPPED → DELIVERED. Also CANCELLED / RETURNED where allowed. shippingAmount is required when confirming if it is still 0 (A TO Z). LCS-quoted orders can be confirmed without sending shippingAmount.',
  })
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOrderStatusDto,
  ) {
    return this.ordersService.updateStatus(id, dto.status, {
      courier: dto.courier?.trim() || undefined,
      trackingNumber: dto.trackingNumber?.trim() || undefined,
      trackingUrl: dto.trackingUrl?.trim() || undefined,
      shippingAmount: dto.shippingAmount,
    });
  }
}
