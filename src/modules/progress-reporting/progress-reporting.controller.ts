import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ProgressReportingService } from '@modules/progress-reporting/progress-reporting.service';
import { GetUser } from '@common/decorators/get-user.decorator';
import { User } from '@common/database/models/user.model';
import { CheckPermission } from '@common/decorators/permission.decorator';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { ProgressReportingPermissionEntity } from '@common/permissions/entities';
import { ProgressReportingListDto } from '@modules/progress-reporting/dto/progress-reporting-list.dto';
import { MarkAsCompleteDto } from '@modules/progress-reporting/dto/mark-as-complete.dto';
import { IdDtoPG } from '@common/validation/common.dto';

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

  @Get('/complete/permissions')
  @CheckPermission(
    EPermissionAction.GET_PROGRESS_REPORTING_LIST,
    ProgressReportingPermissionEntity,
  )
  async getCompletePermissions(@GetUser() user: User) {
    return this.progressReportingService.userCompletePermissions(user);
  }

  @Post('/complete/:id')
  @CheckPermission(
    EPermissionAction.GET_PROGRESS_REPORTING_LIST,
    ProgressReportingPermissionEntity,
  )
  async markAsComplete(
    @GetUser() user: User,
    @Param() query: IdDtoPG,
    @Body() data: MarkAsCompleteDto,
  ) {
    return this.progressReportingService.markAsComplete(user, query.id, data);
  }
}
