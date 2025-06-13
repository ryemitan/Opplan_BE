import { ApiProperty } from '@nestjs/swagger';
import {
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';
import { EAssessmentLevelIdObjective } from '@common/enums/assessment-level.enum';
import { CreateObjectiveTier1Dto } from '@modules/objective/dto/create/create-objective-tier-1.dto';
import { plainToInstance, Type } from 'class-transformer';
import { CreateObjectiveTier175Dto } from '@modules/objective/dto/create/create-objective-tier-1-75.dto';
import { CreateObjectiveTier2Dto } from '@modules/objective/dto/create/create-objective-tier-2.dto';

export class CreateObjectiveDto {
  @ApiProperty({
    type: 'number',
    enum: Object.values(EAssessmentLevelIdObjective).filter(
      (item) => typeof item === 'number',
    ),
  })
  @IsInt()
  tierId: EAssessmentLevelIdObjective;

  @IsNotEmpty()
  @IsString()
  name: string; // Must for all tiers

  @IsOptional()
  @IsInt()
  divisionId?: number; // Must only for tier 1.75

  @IsOptional()
  @IsInt()
  departmentId?: number; // Must only for tier 2

  @IsOptional()
  @IsInt({ each: true })
  @IsArray()
  @Type(() => Number)
  parentIds?: number[]; // Must only for tier 1.75 and 2

  static fromTier1Dto(dto: CreateObjectiveTier1Dto): CreateObjectiveDto {
    return plainToInstance(CreateObjectiveDto, {
      tierId: EAssessmentLevelIdObjective.TIER_1,
      name: dto.name,
    } satisfies CreateObjectiveDto);
  }

  static fromTier175Dto(dto: CreateObjectiveTier175Dto): CreateObjectiveDto {
    return plainToInstance(CreateObjectiveDto, {
      tierId: EAssessmentLevelIdObjective.TIER_175,
      name: dto.name,
      divisionId: dto.divisionId,
      parentIds: dto.parentIds,
    } satisfies CreateObjectiveDto);
  }

  static fromTier2Dto(dto: CreateObjectiveTier2Dto): CreateObjectiveDto {
    return plainToInstance(CreateObjectiveDto, {
      tierId: EAssessmentLevelIdObjective.TIER_2,
      name: dto.name,
      departmentId: dto.departmentId,
      parentIds: dto.parentIds,
    } satisfies CreateObjectiveDto);
  }
}

// export class old_CreateObjectiveDto {
//   @ApiProperty({
//     type: 'number',
//     enum: Object.values(EAssessmentLevelIdObjective).filter(
//       (item) => typeof item === 'number',
//     ),
//   })
//   @IsInt()
//   tierId: EAssessmentLevelIdObjective;

//   @IsNotEmpty()
//   @IsString()
//   name: string; // Must for all tiers

//   @IsOptional()
//   @IsInt({ each: true })
//   @IsArray()
//   @Type(() => Number)
//   divisionIds?: number[]; // Must only for tier 1.75

//   @IsOptional()
//   @IsInt({ each: true })
//   @IsArray()
//   @Type(() => Number)
//   departmentIds?: number[]; // Must only for tier 2

//   static fromTier1Dto(dto: CreateObjectiveTier1Dto): CreateObjectiveDto {
//     return plainToInstance(CreateObjectiveDto, {
//       tierId: EAssessmentLevelIdObjective.TIER_1,
//       name: dto.name,
//     } satisfies CreateObjectiveDto);
//   }

//   static fromTier175Dto(dto: CreateObjectiveTier175Dto): CreateObjectiveDto {
//     return plainToInstance(CreateObjectiveDto, {
//       tierId: EAssessmentLevelIdObjective.TIER_175,
//       name: dto.name,
//       divisionIds: dto.divisionIds,
//     } satisfies CreateObjectiveDto);
//   }

//   static fromTier2Dto(dto: CreateObjectiveTier2Dto): CreateObjectiveDto {
//     return plainToInstance(CreateObjectiveDto, {
//       tierId: EAssessmentLevelIdObjective.TIER_2,
//       name: dto.name,
//       departmentIds: dto.departmentIds,
//     } satisfies CreateObjectiveDto);
//   }
// }
