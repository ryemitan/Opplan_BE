import { Transaction } from 'sequelize';
import { Injectable, NotFoundException } from '@nestjs/common';
import { AssessmentLevelRepository } from '@modules/assessment-level/assessment.level.repository';
import {
  EAssessmentLevelIdObjective,
  EAssessmentLevelOP,
  EAssessmentLevelType,
} from '@common/enums/assessment-level.enum';
import { AssessmentLevel } from '@common/database/models/assessment-level.model';
import { IPaginationOutput } from '@common/interfaces/pagination-output.interface';
import { User } from '@common/database/models/user.model';
import { ERole } from '@modules/user-role/enums/role.enum';
import { COMMON_ERROR_VOCABULARY } from '@common/error-vocabularies/common.error.vocabulary';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';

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
      (level) => level.id === EAssessmentLevelIdObjective.TIER_1,
    );
    const tierOnePointSeventyFive = assessmentLevels.find(
      (level) => level.id === EAssessmentLevelIdObjective.TIER_175,
    );
    const tierTwo = assessmentLevels.find(
      (level) => level.id === EAssessmentLevelIdObjective.TIER_2,
    );

    for (const role of user.roles) {
      if (
        [
          ERole.PLATFORM_ADMINISTRATOR,
          ERole.EXECUTIVE,
          ERole.DELEGATED_AUTHORITY,
        ].includes(role.role)
      ) {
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

      if (role.role === ERole.PERSONAL_ASSISTANT) {
        const personalAssistantInDivision = role.roleAssignments.find(
          (assignment) => assignment.entityType === EUserAssignment.DIVISION,
        );
        const personalAssistantInDepartment = role.roleAssignments.find(
          (assignment) => assignment.entityType === EUserAssignment.DEPARTMENT,
        );

        if (personalAssistantInDivision) {
          accessToAssessmentLevels.push(tierTwo, tierOnePointSeventyFive);
        }

        if (personalAssistantInDepartment) {
          accessToAssessmentLevels.push(tierTwo);
        }
      }
    }

    const tierIds = [];
    const result = accessToAssessmentLevels
      .filter((tier) => {
        if (!tierIds.includes(tier.id)) {
          tierIds.push(tier.id);
          return true;
        }
      })
      .sort((a, b) => a.id - b.id);

    return {
      rows: result,
      count: result.length,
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

  async findOneById(
    id: number,
    throwError = true,
    transaction?: Transaction,
  ): Promise<AssessmentLevel> {
    const assessmentLevel = await this.assessmentLevelRepository.findOne(
      id,
      transaction,
    );

    if (!assessmentLevel && throwError) {
      throw new NotFoundException(COMMON_ERROR_VOCABULARY.ENTITY_NOT_FOUND);
    }

    return assessmentLevel;
  }
}
