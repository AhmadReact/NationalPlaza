import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/decorators/public.decorator';
import { HomeService } from './home.service';

@ApiTags('Home')
@Controller('home')
export class HomeController {
  constructor(private readonly homeService: HomeService) {}

  @Public()
  @Get()
  @ApiOperation({
    summary: 'Storefront homepage',
    description:
      'Returns Shop by Category cards and merchandised product rows. Hero banners stay on GET /banners?placement=HOME_HERO.',
  })
  getStorefront() {
    return this.homeService.getStorefront();
  }
}
