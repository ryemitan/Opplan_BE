import { Transaction } from 'sequelize';
import { Injectable } from '@nestjs/common';
import { AssessmentLevelRepository } from '@modules/assessment-level/assessment.level.repository';
import {
  EAssessmentLevelOP,
  EAssessmentLevelType,
} from '@common/enums/assessment-level.enum';
import { AssessmentLevel } from '@common/database/models/assessment-level.model';
import { IPaginationOutput } from '@common/interfaces/pagination-output.interface';

@Injectable()
export class AssessmentLevelService {
  constructor(
    private readonly assessmentLevelRepository: AssessmentLevelRepository,
  ) {}

  async findAllByType(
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
