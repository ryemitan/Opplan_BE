import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ProgressReportingService } from '@modules/progress-reporting/progress-reporting.service';

@ApiTags('ProgressReporting')
@Controller('progress-reporting')
export class ProgressReportingController {
  constructor(
    protected readonly progressReportingService: ProgressReportingService,
  ) {}

  @Get()
  async getList() {
    return this.progressReportingService.getList();
  }
}
