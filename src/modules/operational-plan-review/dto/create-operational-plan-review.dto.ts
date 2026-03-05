import { IsEnum, IsNotEmpty, IsString } from 'class-validator';
import { EOperationalPlanReviewStage } from '../enums/operational-plan-review-stage.enum';

export class CreateOperationalPlanReviewDto {
  @IsString()
  @IsNotEmpty()
  documentId: string;

  @IsEnum(EOperationalPlanReviewStage)
  stage: EOperationalPlanReviewStage;
}
