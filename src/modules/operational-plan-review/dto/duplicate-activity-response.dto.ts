import { ApiProperty } from '@nestjs/swagger';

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
}

export class DuplicateCheckResponseDto {
  @ApiProperty({ type: [DuplicateActivityResponseDto] })
  duplicates: DuplicateActivityResponseDto[];

  @ApiProperty()
  totalDuplicates: number;
}
