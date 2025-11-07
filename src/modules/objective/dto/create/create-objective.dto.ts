import { ApiProperty } from '@nestjs/swagger';
import {
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  ValidateIf,
} from 'class-validator';
import { EAssessmentLevelIdObjective } from '@common/enums/assessment-level.enum';
import { Type } from 'class-transformer';
import {
  ICreateObjectiveFromTier1Params,
  ICreateObjectiveFromTier25Params,
  ICreateObjectiveFromTier2DepartmentParams,
  ICreateObjectiveFromTier2DivisionParams,
  ICreateObjectiveParams,
} from '@modules/objective/interfaces/manipulate-objective.interface';
import { IsTier2Valid } from '@common/validation/custom-validation-functions';

export class CreateObjectiveDto implements ICreateObjectiveParams {
  @ApiProperty({
    type: 'number',
    enum: Object.values(EAssessmentLevelIdObjective).filter(
      (item) => typeof item === 'number',
    ),
  })
  @IsInt()
  @IsTier2Valid()
  tierId: EAssessmentLevelIdObjective;

  @IsNotEmpty()
  @IsString()
  name: string;

  @ValidateIf(
    (obj: CreateObjectiveDto) =>
      obj.tierId === EAssessmentLevelIdObjective.TIER_2,
  )
  @IsOptional()
  @IsInt()
  divisionId?: number; // For Tier 2 Division → Cluster

  @ValidateIf(
    (obj: CreateObjectiveDto) =>
      obj.tierId === EAssessmentLevelIdObjective.TIER_2 ||
      obj.tierId === EAssessmentLevelIdObjective.TIER_2_5,
  )
  @IsOptional()
  @IsInt()
  departmentId?: number; // For Tier 2 Department → Cluster or Tier 2.5 Department → Division → Cluster

  @ValidateIf(
    (obj: CreateObjectiveDto) =>
      obj.tierId === EAssessmentLevelIdObjective.TIER_2 ||
      obj.tierId === EAssessmentLevelIdObjective.TIER_2_5,
  )
  @IsNotEmpty({
    message: 'parentIds are required for Tier 2 and Tier 2.5 objectives',
  })
  @IsArray()
  @IsInt({ each: true })
  @Type(() => Number)
  parentIds?: number[]; // Required for Tier 2 and 2.5

  static fromTier1(
    params: ICreateObjectiveFromTier1Params,
  ): ICreateObjectiveParams {
    return {
      tierId: EAssessmentLevelIdObjective.TIER_1,
      name: params.name,
    };
  }

  static fromTier2Division(
    params: ICreateObjectiveFromTier2DivisionParams,
  ): CreateObjectiveDto {
    // Division → Cluster (Tier 2)
    return {
      tierId: EAssessmentLevelIdObjective.TIER_2,
      name: params.name,
      divisionId: params.divisionId,
      parentIds: params.parentIds,
    };
  }

  static fromTier2Department(
    params: ICreateObjectiveFromTier2DepartmentParams,
  ): CreateObjectiveDto {
    // Department → Cluster (Tier 2)
    return {
      tierId: EAssessmentLevelIdObjective.TIER_2,
      name: params.name,
      departmentId: params.departmentId,
      parentIds: params.parentIds,
    };
  }

  static fromTier25(
    params: ICreateObjectiveFromTier25Params,
  ): CreateObjectiveDto {
    // Department → Division → Cluster (Tier 2.5)
    return {
      tierId: EAssessmentLevelIdObjective.TIER_2_5,
      name: params.name,
      departmentId: params.departmentId,
      parentIds: params.parentIds,
    };
  }
}
