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
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/decorators/public.decorator';
import { CartService } from './cart.service';
import { AddCartItemDto, UpdateCartItemDto } from './dto/cart.dto';

@ApiTags('Guest Cart')
@Public()
@Controller('cart/guest')
export class GuestCartController {
  constructor(private readonly cartService: CartService) {}

  @Post()
  @ApiOperation({ summary: 'Create a guest shopping cart' })
  create() {
    return this.cartService.createGuestCart();
  }

  @Get(':guestToken')
  @ApiOperation({ summary: 'Get a guest cart by token' })
  findOne(@Param('guestToken', ParseUUIDPipe) guestToken: string) {
    return this.cartService.getGuestCart(guestToken);
  }

  @Post(':guestToken/items')
  @ApiOperation({ summary: 'Add an item to the guest cart' })
  addItem(
    @Param('guestToken', ParseUUIDPipe) guestToken: string,
    @Body() dto: AddCartItemDto,
  ) {
    return this.cartService.addGuestItem(guestToken, dto);
  }

  @Patch(':guestToken/items/:productId')
  @ApiOperation({ summary: 'Update guest cart item quantity (0 removes)' })
  updateItem(
    @Param('guestToken', ParseUUIDPipe) guestToken: string,
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() dto: UpdateCartItemDto,
  ) {
    return this.cartService.updateGuestItem(guestToken, productId, dto);
  }

  @Delete(':guestToken/items/:productId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remove an item from the guest cart' })
  removeItem(
    @Param('guestToken', ParseUUIDPipe) guestToken: string,
    @Param('productId', ParseUUIDPipe) productId: string,
  ) {
    return this.cartService.removeGuestItem(guestToken, productId);
  }

  @Delete(':guestToken')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Clear all items from the guest cart' })
  clear(@Param('guestToken', ParseUUIDPipe) guestToken: string) {
    return this.cartService.clearGuestCart(guestToken);
  }
}
