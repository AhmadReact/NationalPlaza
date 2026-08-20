import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/decorators/public.decorator';
import { CheckoutService } from './checkout.service';
import {
  GuestCheckoutRequestDto,
  GuestPlaceOrderRequestDto,
} from './dto/checkout.dto';

@ApiTags('Guest Checkout')
@Public()
@Controller('checkout/guest')
export class GuestCheckoutController {
  constructor(private readonly checkoutService: CheckoutService) {}

  @Post('preview')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Preview guest checkout totals (no account required — uses guest cart + inline address)',
  })
  preview(@Body() dto: GuestCheckoutRequestDto) {
    return this.checkoutService.previewGuest(dto);
  }

  @Post('otp')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Validate guest checkout and send a 6-digit WhatsApp Authentication OTP. Required before placing an order.',
  })
  requestOtp(@Body() dto: GuestCheckoutRequestDto) {
    return this.checkoutService.requestGuestOtp(dto);
  }

  @Post()
  @ApiOperation({
    summary:
      'Verify the WhatsApp OTP and place a guest order from the guest cart',
  })
  placeOrder(@Body() dto: GuestPlaceOrderRequestDto) {
    return this.checkoutService.placeGuestOrder(dto);
  }
}
