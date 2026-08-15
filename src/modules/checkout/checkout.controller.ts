import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface';
import { CheckoutService } from './checkout.service';
import { CheckoutRequestDto } from './dto/checkout.dto';

@ApiTags('Checkout')
@ApiBearerAuth()
@Controller('customer/checkout')
export class CheckoutController {
  constructor(private readonly checkoutService: CheckoutService) {}

  @Post('preview')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Preview order summary (shipping, billing, delivery, tax, coupon)',
  })
  preview(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CheckoutRequestDto,
  ) {
    return this.checkoutService.preview(user.id, dto);
  }

  @Post()
  @ApiOperation({
    summary: 'Place order from cart with full checkout details',
  })
  placeOrder(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CheckoutRequestDto,
  ) {
    return this.checkoutService.placeOrder(user.id, dto);
  }
}
