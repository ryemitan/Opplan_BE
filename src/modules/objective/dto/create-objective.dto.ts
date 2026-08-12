import { ApiProperty } from '@nestjs/swagger';
import {
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  ICreateObjectiveFromTier1Params,
  ICreateObjectiveFromTier25Params,
  ICreateObjectiveFromTier2DepartmentParams,
  ICreateObjectiveFromTier2DivisionParams,
  ICreateObjectiveParams,
} from '@modules/objective/interfaces/manipulate-objective.interface';
/**
 * AOP-6922: `tierId` is any objective-usable `assessment_level` id, no longer the
 * fixed 5/6/7 set, so the DTO can only check that it is an integer. Every
 * tier-dependent rule — is the tier objective-usable, is it retired, which org
 * entity does this rung require, are parents required — needs the tier's
 * organizational level from the database and therefore lives in
 * `ObjectiveService`, which is the only layer that can resolve it. The
 * cross-field `@ValidateIf` predicates and the `IsTier2Valid` decorator that
 * encoded those rules against literal ids are gone.
 */
export class CreateObjectiveDto implements ICreateObjectiveParams {
  @ApiProperty({
    type: 'number',
    description:
      'Objective-usable tier id (an objective-type assessment_level id). Validated against the managed tier set at the service layer.',
    example: 6,
  })
  @IsInt()
  tierId: number;

  @IsNotEmpty()
  @IsString()
  name: string;

  @IsOptional()
  @IsInt()
  divisionId?: number; // Division-rung objectives that belong to a Division

  @IsOptional()
  @IsInt()
  departmentId?: number; // Division-rung (standalone) or Reporting-Department-rung objectives

  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  @Type(() => Number)
  parentIds?: number[]; // Required for every rung below Cluster — enforced by rung in the service

  static fromTier1(
    params: ICreateObjectiveFromTier1Params,
  ): ICreateObjectiveParams {
    return {
      tierId: params.tierId,
      name: params.name,
    };
  }

  static fromTier2Division(
    params: ICreateObjectiveFromTier2DivisionParams,
  ): CreateObjectiveDto {
    // Division → Cluster (Tier 2)
    return {
      tierId: params.tierId,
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
      tierId: params.tierId,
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
      tierId: params.tierId,
      name: params.name,
      departmentId: params.departmentId,
      parentIds: params.parentIds,
    };
  }
}
