import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ProgressReportingService } from '@modules/progress-reporting/progress-reporting.service';
import { GetUser } from '@common/decorators/get-user.decorator';
import { User } from '@common/database/models/user.model';
import { CheckPermission } from '@common/decorators/permission.decorator';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { ProgressReportingPermissionEntity } from '@common/permissions/entities';
import { ProgressReportingListDto } from '@modules/progress-reporting/dto/progress-reporting-list.dto';

@ApiTags('ProgressReporting')
@Controller('progress-reporting')
export class ProgressReportingController {
  constructor(
    protected readonly progressReportingService: ProgressReportingService,
  ) {}

  @Get()
  @CheckPermission(
    EPermissionAction.GET_PROGRESS_REPORTING_LIST,
    ProgressReportingPermissionEntity,
  )
  async getList(
    @GetUser() user: User,
    @Query() data: ProgressReportingListDto,
  ) {
    return this.progressReportingService.getList(user, data);
  }
}
