import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiResponse, ApiTags } from '@nestjs/swagger';
import { DashboardService } from '@modules/dashboard/dashboard.service';
import { OktaAuthGuard } from '@common/guards/okta-auth.guard';
import { getDashboardTokenResponse } from '@common/response-samples/dashboard.response';

@ApiTags('Dashboard')
@Controller('dashboard')
export class DashboardController {
  constructor(protected readonly dashboardService: DashboardService) {}

  @Get('/token')
  @UseGuards(OktaAuthGuard)
  @ApiResponse(getDashboardTokenResponse)
  getToken() {
    return this.dashboardService.getToken();
  }
}
