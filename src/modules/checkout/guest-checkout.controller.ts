import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/decorators/public.decorator';
import { CheckoutService } from './checkout.service';
import { GuestCheckoutRequestDto } from './dto/checkout.dto';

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

  @Post()
  @ApiOperation({
    summary:
      'Place guest order from guest cart (no sign-up — email + shipping details required)',
  })
  placeOrder(@Body() dto: GuestCheckoutRequestDto) {
    return this.checkoutService.placeGuestOrder(dto);
  }
}
