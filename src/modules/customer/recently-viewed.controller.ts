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
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface';
import { ProductIdDto } from './dto/product-summary.dto';
import { RecentlyViewedService } from './recently-viewed.service';

@ApiTags('Customer Recently Viewed')
@ApiBearerAuth()
@Controller('customer/recently-viewed')
export class RecentlyViewedController {
  constructor(private readonly recentlyViewedService: RecentlyViewedService) {}

  @Get()
  @ApiOperation({ summary: 'List recently viewed products (max 20)' })
  findAll(@CurrentUser() user: AuthenticatedUser) {
    return this.recentlyViewedService.findAll(user.id);
  }

  @Post()
  @ApiOperation({ summary: 'Track a product view' })
  track(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ProductIdDto,
  ) {
    return this.recentlyViewedService.track(user.id, dto.productId);
  }

  @Delete()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Clear recently viewed history' })
  clear(@CurrentUser() user: AuthenticatedUser) {
    return this.recentlyViewedService.clear(user.id);
  }

  @Delete(':productId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remove a product from recently viewed' })
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('productId', ParseUUIDPipe) productId: string,
  ) {
    return this.recentlyViewedService.remove(user.id, productId);
  }
}
