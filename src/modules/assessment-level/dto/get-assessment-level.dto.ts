import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty } from 'class-validator';
import { EAssessmentLevelType } from '@common/enums/assessment-level.enum';

export class GetAssessmentLevelDto {
  @ApiProperty({
    example: EAssessmentLevelType.OP,
    description: 'assessment level type',
    enum: EAssessmentLevelType,
    required: true,
  })
  @IsNotEmpty()
  @IsEnum(EAssessmentLevelType)
  type: EAssessmentLevelType;
}
