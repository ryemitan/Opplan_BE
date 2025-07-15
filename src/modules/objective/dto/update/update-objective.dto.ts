import { CreateObjectiveDto } from '@modules/objective/dto/create/create-objective.dto';
import { plainToInstance } from 'class-transformer';
import { EAssessmentLevelIdObjective } from '@common/enums/assessment-level.enum';
import { UpdateObjectiveTier1Dto } from '@modules/objective/dto/update/create-objective-tier-1.dto';
import { UpdateObjectiveTier175Dto } from '@modules/objective/dto/update/create-objective-tier-1-75.dto';
import { UpdateObjectiveTier2Dto } from '@modules/objective/dto/update/create-objective-tier-2.dto';

export class UpdateObjectiveDto extends CreateObjectiveDto {
  static fromTier1Dto(dto: UpdateObjectiveTier1Dto): CreateObjectiveDto {
    return plainToInstance(CreateObjectiveDto, {
      tierId: EAssessmentLevelIdObjective.TIER_1,
      name: dto.name,
    } satisfies CreateObjectiveDto);
  }

  static fromTier175Dto(dto: UpdateObjectiveTier175Dto): CreateObjectiveDto {
    return plainToInstance(CreateObjectiveDto, {
      tierId: EAssessmentLevelIdObjective.TIER_175,
      name: dto.name,
      divisionId: dto.divisionId,
      parentIds: dto.parentIds,
    } satisfies CreateObjectiveDto);
  }

  static fromTier2Dto(dto: UpdateObjectiveTier2Dto): CreateObjectiveDto {
    return plainToInstance(CreateObjectiveDto, {
      tierId: EAssessmentLevelIdObjective.TIER_2,
      name: dto.name,
      departmentId: dto.departmentId,
      parentIds: dto.parentIds,
    } satisfies CreateObjectiveDto);
  }
}
