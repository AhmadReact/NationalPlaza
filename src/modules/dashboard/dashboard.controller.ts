import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '../../generated/prisma/client';
import { Permissions } from '../auth/decorators/permissions.decorator';
import { DashboardQueryDto } from './dto/dashboard.dto';
import { DashboardService } from './dashboard.service';

@ApiTags('Dashboard')
@ApiBearerAuth()
@Permissions(Permission.REPORTS)
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get()
  @ApiOperation({
    summary: 'Full dashboard overview',
    description:
      'Revenue, orders, customers, charts, top products, and low-stock alerts for the selected period.',
  })
  overview(@Query() query: DashboardQueryDto) {
    return this.dashboardService.getOverview(query);
  }

  @Get('summary')
  @ApiOperation({
    summary: 'KPI summary cards (with period-over-period change)',
  })
  summary(@Query() query: DashboardQueryDto) {
    return this.dashboardService.getSummary(query);
  }

  @Get('charts')
  @ApiOperation({
    summary:
      'Chart series for revenue, orders, customers, and order status mix',
  })
  charts(@Query() query: DashboardQueryDto) {
    return this.dashboardService.getCharts(query);
  }

  @Get('top-products')
  @ApiOperation({ summary: 'Top-selling products by units and revenue' })
  topProducts(@Query() query: DashboardQueryDto) {
    return this.dashboardService.getTopProducts(query);
  }

  @Get('low-stock')
  @ApiOperation({ summary: 'Products at or below low-stock threshold' })
  lowStock(@Query() query: DashboardQueryDto) {
    return this.dashboardService.getLowStock(query);
  }
}
