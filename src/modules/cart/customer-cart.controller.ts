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
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface';
import { CartService } from './cart.service';
import {
  AddCartItemDto,
  MergeCartDto,
  UpdateCartItemDto,
} from './dto/cart.dto';

@ApiTags('Customer Cart')
@ApiBearerAuth()
@Controller('customer/cart')
export class CustomerCartController {
  constructor(private readonly cartService: CartService) {}

  @Get()
  @ApiOperation({ summary: 'Get the authenticated customer cart' })
  findOne(@CurrentUser() user: AuthenticatedUser) {
    return this.cartService.getCustomerCart(user.id);
  }

  @Post('items')
  @ApiOperation({ summary: 'Add an item to the customer cart' })
  addItem(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: AddCartItemDto,
  ) {
    return this.cartService.addCustomerItem(user.id, dto);
  }

  @Patch('items/:productId')
  @ApiOperation({ summary: 'Update customer cart item quantity (0 removes)' })
  updateItem(
    @CurrentUser() user: AuthenticatedUser,
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() dto: UpdateCartItemDto,
  ) {
    return this.cartService.updateCustomerItem(user.id, productId, dto);
  }

  @Delete('items/:productId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remove an item from the customer cart' })
  removeItem(
    @CurrentUser() user: AuthenticatedUser,
    @Param('productId', ParseUUIDPipe) productId: string,
  ) {
    return this.cartService.removeCustomerItem(user.id, productId);
  }

  @Delete()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Clear the customer cart' })
  clear(@CurrentUser() user: AuthenticatedUser) {
    return this.cartService.clearCustomerCart(user.id);
  }

  @Post('merge')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Merge a guest cart into the customer cart after login',
  })
  merge(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: MergeCartDto,
  ) {
    return this.cartService.mergeGuestCart(user.id, dto.guestToken);
  }
}
