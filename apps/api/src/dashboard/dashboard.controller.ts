import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  dashboardQuerySchema,
  dashboardSchema,
  type DashboardQuery,
  type DashboardView,
} from './dashboard.schemas.js';
import { DashboardService } from './dashboard.service.js';

@ApiTags('dashboard')
@ApiBearerAuth()
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get()
  @ApiOperation({ summary: 'Indicadores do período, calculados a partir do banco' })
  @ApiOkResponse({ standardSchema: dashboardSchema })
  summary(@Query({ schema: dashboardQuerySchema }) query: DashboardQuery): Promise<DashboardView> {
    return this.dashboard.summary(query);
  }
}
