import { Controller, Get } from '@nestjs/common';
import { ApiResponse, ApiTags } from '@nestjs/swagger';
import { AssessmentLevelService } from '@modules/assessment-level/assessment.level.service';
import { IPaginationOutput } from '@common/interfaces/pagination-output.interface';
import { AssessmentLevel } from '@common/database/models/assessment-level.model';
import { getAssessmentLevelListResponse } from '@common/response-samples/assessment-level.response';
import { EAssessmentLevelType } from '@common/enums/assessment-level.enum';
import { CheckPermission } from '@common/decorators/permission.decorator';
import { EPermissionAction } from '@common/enums/permission-action.enum';

@ApiTags('Assessment Level')
@Controller('assessment-level')
export class AssessmentLevelController {
  constructor(
    protected readonly assessmentLevelService: AssessmentLevelService,
  ) {}

  @Get('/')
  @CheckPermission(
    EPermissionAction.MANIPULATE_ASSESSMENT_LEVEL,
    'assessment-level',
  )
  @ApiResponse(getAssessmentLevelListResponse)
  findAllForObjectives(): Promise<IPaginationOutput<AssessmentLevel>> {
    return this.assessmentLevelService.findAllByType(
      EAssessmentLevelType.OBJECTIVE,
    );
  }
}
