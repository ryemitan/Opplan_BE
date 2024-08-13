import { Controller, Get, Query } from '@nestjs/common';
import { ApiResponse, ApiTags } from '@nestjs/swagger';
import { GetAssessmentLevelDto } from '@modules/assessment-level/dto/get-assessment-level.dto';
import { AssessmentLevelService } from '@modules/assessment-level/assessment.level.service';
import { IPaginationOutput } from '@common/interfaces/pagination-output.interface';
import { AssessmentLevel } from '@common/database/models/assessment-level.model';
import { getAssessmentLevelListResponse } from '@common/response-samples/assessment-level.response';

@ApiTags('Assessment Level')
@Controller('assessment-level')
export class AssessmentLevelController {
  constructor(
    protected readonly assessmentLevelService: AssessmentLevelService,
  ) {}

  @Get('/')
  @ApiResponse(getAssessmentLevelListResponse)
  findAllClusters(
    @Query() assessmentLevelDto: GetAssessmentLevelDto,
  ): Promise<IPaginationOutput<AssessmentLevel>> {
    return this.assessmentLevelService.findAllByType(assessmentLevelDto.type);
  }
}
