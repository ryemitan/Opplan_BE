import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiResponse, ApiTags } from '@nestjs/swagger';
import { DashboardService } from '@modules/dashboard/dashboard.service';
import { OktaAuthGuard } from '@common/guards/okta-auth.guard';
import { getDashboardTokenResponse } from '@common/response-samples/dashboard.response';
import { GetTokenDto } from '@modules/dashboard/dto/get-token.dto';

@ApiTags('Dashboard')
@Controller('dashboard')
export class DashboardController {
  constructor(protected readonly dashboardService: DashboardService) {}

  @Get('/token')
  @UseGuards(OktaAuthGuard)
  @ApiResponse(getDashboardTokenResponse)
  getToken(@Query() query: GetTokenDto) {
    return this.dashboardService.getTokens(query.ids);
  }
}
