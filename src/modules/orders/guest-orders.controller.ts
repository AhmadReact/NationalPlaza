import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/decorators/public.decorator';
import { LookupGuestOrderDto } from './dto/lookup-guest-order.dto';
import { OrdersService } from './orders.service';

@ApiTags('Guest Orders')
@Public()
@Controller('guest/orders')
export class GuestOrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post('lookup')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Look up a guest order by order number and checkout email (no account)',
  })
  lookup(@Body() dto: LookupGuestOrderDto) {
    return this.ordersService.lookupGuestOrder(dto);
  }

  @Get(':id')
  @ApiOperation({
    summary:
      'Get a guest order by id (View Order link in email — no account required)',
  })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.ordersService.findGuestOrder(id);
  }
}
