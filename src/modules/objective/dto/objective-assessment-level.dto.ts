import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum } from 'class-validator';
import { EAssessmentLevelIdObjective } from '@common/enums/assessment-level.enum';

export class ObjectiveAssessmentLevelDto {
  @ApiProperty({
    enum: EAssessmentLevelIdObjective,
    description: 'Assessment tier ID',
    example: EAssessmentLevelIdObjective.TIER_1,
  })
  @Type(() => Number)
  @IsEnum(EAssessmentLevelIdObjective)
  tierId: EAssessmentLevelIdObjective;
}
