import { IsNumber, IsString } from 'class-validator';

export class ResolveDuplicateDto {
  @IsString()
  stepId: string;

  @IsNumber()
  activityDuplicateId: number;
}
