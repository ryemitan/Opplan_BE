import { Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ActivityDuplicateDetectionService } from '../services/activity-duplicate-detection.service';
import { CheckPermission } from '@common/decorators/permission.decorator';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { OktaAuthGuard } from '@common/guards/okta-auth.guard';
import { ActivityDuplicateService } from '@modules/operational-plan-review/services/activity-duplicate.service';
import { IdDtoMongo } from '@common/validation/common.dto';
import { OPActivityDuplicatePermissionEntity } from '@common/permissions/entities';

@ApiTags('Activity Duplicates')
@ApiBearerAuth()
@Controller('operation-plan-review/duplicates')
@UseGuards(OktaAuthGuard)
export class ActivityDuplicateController {
  constructor(
    private readonly activityDuplicateDetectionService: ActivityDuplicateDetectionService,
    private readonly activityDuplicateService: ActivityDuplicateService,
  ) {}

  @Get(':stepId')
  @CheckPermission(
    EPermissionAction.CAN_RESOLVE_DUPLICATES,
    OPActivityDuplicatePermissionEntity,
  )
  @ApiOperation({ summary: 'Get duplicates per sub-activity / child' })
  @ApiResponse({
    status: 200,
    description:
      'Returns a list of duplicated activities related to current activity',
  })
  async findDuplicates(@Param('stepId') stepId: number) {
    return this.activityDuplicateService.findAllDuplicatesByStep(stepId);
  }

  @Post(':stepId/resolve')
  @CheckPermission(
    EPermissionAction.CAN_RESOLVE_DUPLICATES,
    OPActivityDuplicatePermissionEntity,
  )
  @ApiOperation({ summary: 'Mark a duplicate / step as resolved' })
  @ApiResponse({ status: 200, description: 'Duplicate marked as resolved' })
  async resolveDuplicate(@Param('stepId') stepId: number) {
    return this.activityDuplicateDetectionService.markAsNonDuplicate(stepId);
  }

  // @TODO: Deprecated. Remove if not used.
  // @Post(':documentId/reject')
  // @CheckPermission(
  //   EPermissionAction.CAN_RESOLVE_DUPLICATES,
  //   OPActivityDuplicatePermissionEntity,
  // )
  // @ApiOperation({ summary: 'Reject all duplicates for a document' })
  // @ApiResponse({
  //   status: 200,
  //   description: 'All duplicates marked as rejected',
  // })
  // async rejectDuplicates(@Param('documentId') documentId: string) {
  //   return await this.activityDuplicateDetectionService.deleteDuplicatesByOp({
  //     documentId,
  //   });
  // }
}
