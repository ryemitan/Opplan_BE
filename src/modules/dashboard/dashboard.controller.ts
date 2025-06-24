import { Controller, Get, Query, Res, UseGuards } from '@nestjs/common';
import { ApiResponse, ApiTags } from '@nestjs/swagger';
import { DashboardService } from '@modules/dashboard/dashboard.service';
import { OktaAuthGuard } from '@common/guards/okta-auth.guard';
import { getDashboardTokenResponse } from '@common/response-samples/dashboard.response';
import { GetTokenDto } from '@modules/dashboard/dto/get-token.dto';
import { GenerateImageDto } from '@modules/dashboard/dto/generate-image.dto';
import { GetUser } from '@common/decorators/get-user.decorator';
import { User } from '@common/database/models/user.model';
import { Response } from 'express';

@ApiTags('Dashboard')
@Controller('dashboard')
export class DashboardController {
  constructor(protected readonly dashboardService: DashboardService) {}

  @Get('/token')
  @UseGuards(OktaAuthGuard)
  @ApiResponse(getDashboardTokenResponse)
  getToken(@Query() query: GetTokenDto, @GetUser() user: User) {
    return this.dashboardService.getTokens(query.ids, user);
  }

  @Get('/image')
  @UseGuards(OktaAuthGuard)
  async getImage(
    @Query() query: GenerateImageDto,
    @GetUser() user: User & { token: string },
  ) {
    const result = await this.dashboardService.getImage(query, user.token);

    return {
      fileName: result.fileName,
    };
  }
}
