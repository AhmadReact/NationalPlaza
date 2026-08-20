import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface';
import { CheckoutService } from './checkout.service';
import {
  CheckoutRequestDto,
  PlaceOrderRequestDto,
} from './dto/checkout.dto';

@ApiTags('Checkout')
@ApiBearerAuth()
@Controller('customer/checkout')
export class CheckoutController {
  constructor(private readonly checkoutService: CheckoutService) {}

  @Post('preview')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Preview order summary (address, delivery, tax, coupon). Shipping is quoted by staff on confirm.',
  })
  preview(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CheckoutRequestDto,
  ) {
    return this.checkoutService.preview(user.id, dto);
  }

  @Post('otp')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Validate checkout and send a 6-digit WhatsApp Authentication OTP. Required before placing an order.',
  })
  requestOtp(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CheckoutRequestDto,
  ) {
    return this.checkoutService.requestOtp(user.id, dto);
  }

  @Post()
  @ApiOperation({
    summary:
      'Verify the WhatsApp OTP and place the order from the customer cart',
  })
  placeOrder(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: PlaceOrderRequestDto,
  ) {
    return this.checkoutService.placeOrder(user.id, dto);
  }
}
