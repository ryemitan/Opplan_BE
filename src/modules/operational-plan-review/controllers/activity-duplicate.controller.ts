import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ActivityDuplicateDetectionService } from '../services/activity-duplicate-detection.service';
import { CheckPermission } from '@common/decorators/permission.decorator';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ResolveDuplicateRequestDto } from '../dto/resolve-duplicate-request.dto';
import { OktaAuthGuard } from '@common/guards/okta-auth.guard';
import { ActivityDuplicationGroup } from '@common/database/models/activity-duplication-group.model';
import { ActivityDuplicateService } from '@modules/operational-plan-review/services/activity-duplicate.service';
import { IdDtoMongo } from '@common/validation/common.dto';

@ApiTags('Activity Duplicates')
@ApiBearerAuth()
@Controller('operational-plan-review/duplicates')
@UseGuards(OktaAuthGuard)
export class ActivityDuplicateController {
  constructor(
    private readonly activityDuplicateDetectionService: ActivityDuplicateDetectionService,
    private readonly activityDuplicateService: ActivityDuplicateService,
  ) {}

  @Get(':id')
  @CheckPermission(
    EPermissionAction.CAN_RESOLVE_DUPLICATES,
    ActivityDuplicationGroup,
  )
  @ApiOperation({ summary: 'Get duplicates for a document' })
  @ApiResponse({
    status: 200,
    description: 'Returns a list of duplicated activities in the document',
  })
  async findDuplicates(@Param() idDto: IdDtoMongo) {
    return this.activityDuplicateService.checkDuplicates(idDto.id);
  }

  @Post(':stepId/resolve')
  @CheckPermission(
    EPermissionAction.CAN_RESOLVE_DUPLICATES,
    ActivityDuplicationGroup,
  )
  @ApiOperation({ summary: 'Mark a duplicate / step as resolved' })
  @ApiResponse({ status: 200, description: 'Duplicate marked as resolved' })
  async resolveDuplicate(
    @Param('documentId') documentId: string,
    @Body() body: ResolveDuplicateRequestDto,
  ) {
    return this.activityDuplicateDetectionService.markAsNonDuplicate(
      documentId,
      body.stepId,
    );
  }

  @Post(':documentId/reject')
  @CheckPermission(
    EPermissionAction.CAN_RESOLVE_DUPLICATES,
    ActivityDuplicationGroup,
  )
  @ApiOperation({ summary: 'Reject all duplicates for a document' })
  @ApiResponse({
    status: 200,
    description: 'All duplicates marked as rejected',
  })
  async rejectDuplicates(@Param('documentId') documentId: string) {
    return this.activityDuplicateDetectionService.rejectDuplicates(documentId);
  }
}
