import { Transaction } from 'sequelize';
import { Injectable } from '@nestjs/common';
import { AssessmentLevelRepository } from '@modules/assessment-level/assessment.level.repository';
import {
  EAssessmentLevelObjective,
  EAssessmentLevelOP,
  EAssessmentLevelType,
} from '@common/enums/assessment-level.enum';
import { AssessmentLevel } from '@common/database/models/assessment-level.model';
import { IPaginationOutput } from '@common/interfaces/pagination-output.interface';
import { User } from '@common/database/models/user.model';
import { ERole } from '@modules/user-role/enums/role.enum';

@Injectable()
export class AssessmentLevelService {
  constructor(
    private readonly assessmentLevelRepository: AssessmentLevelRepository,
  ) {}

  async findAllByType(
    user: User,
    type: EAssessmentLevelType,
    transaction?: Transaction,
  ): Promise<IPaginationOutput<AssessmentLevel>> {
    const { rows: assessmentLevels } =
      await this.assessmentLevelRepository.findAllByType(type, transaction);
    const accessToAssessmentLevels: AssessmentLevel[] = [];

    const tierOne = assessmentLevels.find(
      (level) => level.title === EAssessmentLevelObjective.TIER_1,
    );
    const tierOnePointSeventyFive = assessmentLevels.find(
      (level) => level.title === EAssessmentLevelObjective.TIER_175,
    );
    const tierTwo = assessmentLevels.find(
      (level) => level.title === EAssessmentLevelObjective.TIER_2,
    );

    for (const role of user.roles) {
      if ([ERole.PLATFORM_ADMINISTRATOR, ERole.EXECUTIVE].includes(role.role)) {
        accessToAssessmentLevels.push(
          tierOne,
          tierTwo,
          tierOnePointSeventyFive,
        );
        break;
      }

      if (
        [ERole.DIVISION_ADMINISTRATOR, ERole.MANAGING_DIRECTOR].includes(
          role.role,
        )
      ) {
        accessToAssessmentLevels.push(tierTwo, tierOnePointSeventyFive);
      }

      if (
        [
          ERole.DEPARTMENT_ADMINISTRATOR,
          ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
        ].includes(role.role)
      ) {
        accessToAssessmentLevels.push(tierTwo);
      }
    }

    return {
      rows: accessToAssessmentLevels,
      count: accessToAssessmentLevels.length,
    };
  }

  async findAllByTypeOP(
    type: EAssessmentLevelType,
    transaction?: Transaction,
  ): Promise<IPaginationOutput<AssessmentLevel>> {
    return this.assessmentLevelRepository.findAllByType(type, transaction);
  }

  async findOneByTypeAndTitle(
    type: EAssessmentLevelType,
    title: EAssessmentLevelOP,
    transaction?: Transaction,
  ) {
    return this.assessmentLevelRepository.findOneByTypeAndTitle(
      type,
      title,
      transaction,
    );
  }
}
