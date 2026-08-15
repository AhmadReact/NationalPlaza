import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface';
import { ProductIdDto } from './dto/product-summary.dto';
import { WishlistService } from './wishlist.service';

@ApiTags('Customer Wishlist')
@ApiBearerAuth()
@Controller('customer/wishlist')
export class WishlistController {
  constructor(private readonly wishlistService: WishlistService) {}

  @Get()
  @ApiOperation({ summary: 'List wishlist products (Read all)' })
  findAll(@CurrentUser() user: AuthenticatedUser) {
    return this.wishlistService.findAll(user.id);
  }

  @Get(':productId')
  @ApiOperation({ summary: 'Get a wishlist item by product id (Read one)' })
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('productId', ParseUUIDPipe) productId: string,
  ) {
    return this.wishlistService.findOne(user.id, productId);
  }

  @Post()
  @ApiOperation({ summary: 'Add a product to the wishlist (Create)' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ProductIdDto,
  ) {
    return this.wishlistService.create(user.id, dto.productId);
  }

  @Put('toggle')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Toggle wishlist membership for a product (Update)',
    description: 'Adds the product if missing; removes it if already present.',
  })
  toggle(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ProductIdDto,
  ) {
    return this.wishlistService.toggle(user.id, dto.productId);
  }

  @Delete()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Clear the entire wishlist (Delete all)' })
  clear(@CurrentUser() user: AuthenticatedUser) {
    return this.wishlistService.clear(user.id);
  }

  @Delete(':productId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remove a product from the wishlist (Delete)' })
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('productId', ParseUUIDPipe) productId: string,
  ) {
    return this.wishlistService.remove(user.id, productId);
  }
}
