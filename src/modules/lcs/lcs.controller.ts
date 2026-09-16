import { Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '../../generated/prisma/client';
import { ApiResponse } from '../../common/response/api-response.helper';
import { Permissions } from '../auth/decorators/permissions.decorator';
import { LcsCitiesService } from './lcs-cities.service';
import { LcsClient } from './lcs.client';

@ApiTags('LCS')
@Controller('lcs')
export class LcsController {
  constructor(
    private readonly client: LcsClient,
    private readonly citiesService: LcsCitiesService,
  ) {}

  @Post('cities/sync')
  @ApiBearerAuth()
  @Permissions(Permission.ORDERS)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Refresh cached LCS cities from Leopards' })
  async syncCities() {
    if (!this.client.isConfigured()) {
      return ApiResponse.success(
        { count: 0, configured: false },
        'LCS API credentials are not configured',
      );
    }
    const count = await this.citiesService.sync();
    return ApiResponse.success(
      { count, configured: true },
      `Synced ${count} LCS cities`,
    );
  }
}
