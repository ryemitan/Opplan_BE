import { ApiProperty } from '@nestjs/swagger';
import { ActivityDuplicateStatus } from '@common/enums/activity-duplicate-status.enum';

export class DuplicateActivityResponseDto {
  @ApiProperty()
  activityDuplicateId: number;

  @ApiProperty()
  keyActivityName: string;

  @ApiProperty()
  stepDescription: string;

  @ApiProperty()
  stepId: string;

  @ApiProperty()
  duplicateDocumentId: string;

  @ApiProperty()
  duplicateStepId: string;

  @ApiProperty({ enum: ActivityDuplicateStatus })
  status: ActivityDuplicateStatus;
}

export class DuplicateCheckResponseDto {
  @ApiProperty({ type: [DuplicateActivityResponseDto] })
  duplicates: DuplicateActivityResponseDto[];

  @ApiProperty()
  totalDuplicates: number;
}
